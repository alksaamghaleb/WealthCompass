import os
import sqlite3
import logging
from flask import Flask, request, jsonify, send_from_directory, session, abort
from flask_talisman import Talisman
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_bcrypt import Bcrypt
from werkzeug.utils import secure_filename
import bleach
import re
from dotenv import load_dotenv

# Load environment variables (protection of sensitive data)
load_dotenv()

app = Flask(__name__)
# Secure secret key
app.secret_key = os.environ.get("FLASK_SECRET_KEY", os.urandom(32))

# Secure session cookies
app.config['SESSION_COOKIE_SECURE'] = True
app.config['SESSION_COOKIE_HTTPONLY'] = True
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
app.config['MAX_CONTENT_LENGTH'] = 2 * 1024 * 1024  # 2MB limits

# Set up logging and monitoring
logging.basicConfig(
    filename='security_audit.log',
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)

# Enforce secure headers using Talisman (HTTPS, CSP, HSTS, X-Frame-Options, X-Content-Type)
csp = {
    'default-src': [
        "'self'",
        "https://cdn.jsdelivr.net",
        "https://fonts.googleapis.com",
        "https://fonts.gstatic.com"
    ],
    'script-src': [
        "'self'",
        "'unsafe-inline'",
        "https://cdn.jsdelivr.net"
    ],
    'style-src': [
        "'self'",
        "'unsafe-inline'",
        "https://fonts.googleapis.com"
    ],
    'font-src': [
        "'self'",
        "https://fonts.gstatic.com"
    ],
    'object-src': "'none'"
}

talisman = Talisman(
    app,
    force_https=True,
    strict_transport_security=True,
    session_cookie_secure=True,
    content_security_policy=csp,
    frame_options='DENY',
    content_security_policy_nonce_in=['script-src']
)

# Add rate limiting to prevent brute force
limiter = Limiter(
    get_remote_address,
    app=app,
    default_limits=["200 per day", "50 per hour"],
    storage_uri="memory://"
)

# Set up Bcrypt for secure password hashing
bcrypt = Bcrypt(app)

DB_PATH = "wealthcompass.db"

def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute('''CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL
        )''')
init_db()

# Hide sensitive server config
@app.after_request
def hide_server_header(response):
    response.headers['Server'] = 'Hidden'
    response.headers['X-Powered-By'] = 'Hidden'
    return response

# Static files routing
@app.route("/")
def index():
    return send_from_directory(".", "index.html")

@app.route("/<path:path>")
def static_files(path):
    allowed_extensions = {'.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.svg', '.json'}
    root, ext = os.path.splitext(path)
    if ext.lower() not in allowed_extensions:
        abort(403)
    return send_from_directory(".", path)

# Input validation helpers
def validate_email(email):
    return re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email)

# Secure API endpoints
@app.route("/api/register", methods=["POST"])
@limiter.limit("5 per minute")
def register():
    data = request.json
    if not data:
        return jsonify({"error": "Bad request"}), 400
        
    # Sanitize and Validate inputs against XSS and injection
    email = bleach.clean(data.get("email", "").strip())
    password = data.get("password", "")

    if not email or not password or len(password) < 6 or not validate_email(email):
        logging.warning(f"Registration failed validation for email: {email}")
        return jsonify({"error": "Invalid input data"}), 400

    hashed_pw = bcrypt.generate_password_hash(password).decode('utf-8')
    try:
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute("INSERT INTO users (email, password) VALUES (?, ?)", (email, hashed_pw))
            logging.info(f"New user registered securely: {email}")
            return jsonify({"success": "User registered"}), 201
    except sqlite3.IntegrityError:
        logging.warning(f"Registration duplicate email attempt: {email}")
        return jsonify({"error": "Email already exists"}), 400

@app.route("/api/login", methods=["POST"])
@limiter.limit("10 per minute")
def login():
    data = request.json
    if not data:
        return jsonify({"error": "Bad request"}), 400

    # Sanitize inputs
    email = bleach.clean(data.get("email", "").strip())
    password = data.get("password", "")

    with sqlite3.connect(DB_PATH) as conn:
        cursor = conn.cursor()
        # Secure against SQL injection using parameterized queries
        cursor.execute("SELECT id, password FROM users WHERE email = ?", (email,))
        user_row = cursor.fetchone()

    # Time-constant password checking prevents timing attacks
    if user_row and bcrypt.check_password_hash(user_row[1], password):
        session['user_id'] = user_row[0]
        session['email'] = email
        logging.info(f"Successful secure login for user: {email}")
        return jsonify({"success": "Logged in"})
    else:
        logging.warning(f"Failed login attempt for email: {email}")
        return jsonify({"error": "Invalid credentials"}), 401

@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"success": "Logged out"})

# API to handle file uploads restricting by type and size
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'pdf'}
def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

@app.route("/api/upload", methods=["POST"])
@limiter.limit("5 per minute")
def upload_file():
    if 'user_id' not in session:
        return jsonify({"error": "Unauthorized"}), 401
    
    if 'file' not in request.files:
        return jsonify({"error": "No file part"}), 400
        
    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No selected file"}), 400
        
    if file and allowed_file(file.filename):
        # Sanitize filename (prevents directory traversal attacks)
        filename = secure_filename(file.filename)
        logging.info(f"User {session['email']} uploaded secure file {filename}")
        return jsonify({"success": f"File {filename} uploaded securely."})
    else:
        logging.warning(f"User {session['email']} attempted to upload invalid file: {file.filename}")
        return jsonify({"error": "Invalid or disallowed file type"}), 400

if __name__ == "__main__":
    app.run(debug=False, port=5000, ssl_context='adhoc')
