/* ===================================================
   WealthCompass — script.js
   Full client-side logic & interactions
   =================================================== */

document.addEventListener('DOMContentLoaded', () => {

    /* -----------------------------------------------
       AUTH STATE
    ----------------------------------------------- */
    const authBtn = document.getElementById('authBtn');
    const mobileAuthBtn = document.querySelector('.btn-mobile');

    if (localStorage.getItem('wc_logged_in') === 'true') {
        const handleLogout = async (e) => {
            e.preventDefault();
            try {
                await fetch('/api/logout', { method: 'POST' });
            } catch (err) {
                console.error("Logout error", err);
            }
            localStorage.removeItem('wc_logged_in');
            window.location.reload();
        };

        if (authBtn) {
            authBtn.textContent = 'Log Out';
            authBtn.removeAttribute('href');
            authBtn.addEventListener('click', handleLogout);
        }
        if (mobileAuthBtn) {
            mobileAuthBtn.textContent = 'Log Out';
            mobileAuthBtn.removeAttribute('href');
            mobileAuthBtn.addEventListener('click', handleLogout);
        }
    }

    /* -----------------------------------------------
       MOBILE MENU
    ----------------------------------------------- */
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    const mobileMenu = document.getElementById('mobileMenu');

    if (mobileMenuBtn && mobileMenu) {
        mobileMenuBtn.addEventListener('click', () => {
            const isOpen = mobileMenu.classList.toggle('open');
            mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
            mobileMenu.setAttribute('aria-hidden', String(!isOpen));
        });

        // Close on link click
        mobileMenu.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                mobileMenu.classList.remove('open');
                mobileMenuBtn.setAttribute('aria-expanded', 'false');
                mobileMenu.setAttribute('aria-hidden', 'true');
            });
        });
    }

    /* -----------------------------------------------
       HERO TYPING EFFECT
    ----------------------------------------------- */
    const typedTextEl = document.getElementById('typedText');
    if (typedTextEl) {
        const words = ['Time', 'Hours', 'Effort', 'Purpose', 'Life'];
        let wordIdx = 0;
        let charIdx = 0;
        let deleting = false;

        function typeWord() {
            const currentWord = words[wordIdx];
            if (!deleting) {
                typedTextEl.textContent = currentWord.slice(0, charIdx + 1);
                charIdx++;
                if (charIdx === currentWord.length) {
                    deleting = true;
                    setTimeout(typeWord, 2000);
                    return;
                }
            } else {
                typedTextEl.textContent = currentWord.slice(0, charIdx - 1);
                charIdx--;
                if (charIdx === 0) {
                    deleting = false;
                    wordIdx = (wordIdx + 1) % words.length;
                }
            }
            setTimeout(typeWord, deleting ? 60 : 110);
        }

        setTimeout(typeWord, 1500);
    }

    /* -----------------------------------------------
       HERO STATS COUNTER ANIMATION
    ----------------------------------------------- */
    const statNumbers = document.querySelectorAll('.stat-number[data-target]');

    const animateCounter = (el) => {
        const target = parseInt(el.getAttribute('data-target'), 10);
        const duration = 1500;
        const step = Math.ceil(duration / target);
        let current = 0;

        const timer = setInterval(() => {
            current = Math.min(current + 1, target);
            el.textContent = current + (el.dataset.suffix || '');
            if (current === target) clearInterval(timer);
        }, step);
    };

    if (statNumbers.length > 0) {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting && !entry.target.dataset.done) {
                    entry.target.dataset.done = 'true';
                    animateCounter(entry.target);
                }
            });
        }, { threshold: 0.5 });

        statNumbers.forEach(el => observer.observe(el));
    }

    /* -----------------------------------------------
       SCROLL REVEAL (Fade in sections)
    ----------------------------------------------- */
    const revealEls = document.querySelectorAll('.feature-card, .step-card, .floating-card');
    if (revealEls.length > 0) {
        const revealObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry, i) => {
                if (entry.isIntersecting) {
                    entry.target.style.animationDelay = `${i * 0.08}s`;
                    entry.target.classList.add('revealed');
                    revealObserver.unobserve(entry.target);
                }
            });
        }, { threshold: 0.15 });

        revealEls.forEach(el => {
            el.style.opacity = '0';
            el.style.transform = 'translateY(20px)';
            el.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
            revealObserver.observe(el);
        });
    }

    // Add class to trigger transition
    document.querySelectorAll('.revealed').forEach(el => {
        el.style.opacity = '1';
        el.style.transform = 'translateY(0)';
    });

    /* -----------------------------------------------
       CALCULATOR CORE
    ----------------------------------------------- */
    const calculateBtn = document.getElementById('calculateBtn');
    const resultsGrid = document.getElementById('resultsGrid');
    const emptyState = document.getElementById('emptyState');
    const hourlyDisplay = document.getElementById('hourlyDisplay');
    const hourlyValueEl = document.getElementById('hourlyValue');
    let growthChartInst = null;

    if (!calculateBtn) return; // Not on calculator page

    // Live hourly rate preview
    const salaryInput = document.getElementById('salary');
    const hoursInput = document.getElementById('hours');

    function updateHourlyDisplay() {
        const s = parseFloat(salaryInput?.value);
        const h = parseFloat(hoursInput?.value);
        if (s > 0 && h > 0 && hourlyDisplay && hourlyValueEl) {
            hourlyDisplay.classList.remove('hidden');
            hourlyValueEl.textContent = `$${(s / h).toFixed(2)} / hr`;
        }
    }

    salaryInput?.addEventListener('input', updateHourlyDisplay);
    hoursInput?.addEventListener('input', updateHourlyDisplay);

    /* ---- Main Analyze Function ---- */
    calculateBtn.addEventListener('click', analyzeImpact);

    // Allow Enter key in inputs to trigger calculation
    document.querySelectorAll('.input-wrapper input').forEach(input => {
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') analyzeImpact();
        });
    });

    function analyzeImpact() {
        /* -- Auth Guard -- */
        if (localStorage.getItem('wc_logged_in') !== 'true') {
            if (typeof showAuthModal === 'function') {
                showAuthModal();
            } else {
                window.location.href = 'login.html';
            }
            return;
        }

        const salary = parseFloat(document.getElementById('salary').value);
        const hours = parseFloat(document.getElementById('hours').value);
        const price = parseFloat(document.getElementById('price').value);
        const returnRate = parseFloat(document.getElementById('returnRate').value) / 100;

        if (!salary || !hours || !price || isNaN(returnRate) || salary <= 0 || hours <= 0 || price <= 0) {
            shakeBtn();
            showInlineError('Please fill in all fields with valid positive numbers.');
            return;
        }

        /* -- Loading State -- */
        setBtnLoading(true);

        setTimeout(() => {
            /* ── Core Calculations ── */
            const hourlyWage = salary / hours;
            const timeCostHours = price / hourlyWage;
            const timeCostDays = timeCostHours / 8;
            const percentOfSalary = (price / salary) * 100;
            const years = 10;
            const futureValue = price * Math.pow(1 + returnRate, years);
            const growthMultiplier = futureValue / price;

            const fmt = new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: 'USD',
                maximumFractionDigits: 0
            });

            /* ── Show Results ── */
            setBtnLoading(false);
            revealResults();

            /* ── Update All Cards ── */
            updateTimeCost(timeCostHours, timeCostDays, percentOfSalary);
            updateRiskGauge(percentOfSalary);
            updateOpportunityCost(futureValue, price, growthMultiplier, fmt);
            updateAdvice(timeCostHours, percentOfSalary, futureValue, price, fmt);
            updateChart(price, returnRate, years);

            /* ── Smooth scroll to results on mobile ── */
            if (window.innerWidth < 900) {
                document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }

        }, 600); // Simulate processing delay for UX
    }

    /* -----------------------------------------------
       UI STATE HELPERS
    ----------------------------------------------- */
    function setBtnLoading(isLoading) {
        const btnText = document.getElementById('btnText');
        const btnLoader = document.getElementById('btnLoader');
        const btnIcon = document.getElementById('btnIcon');

        if (isLoading) {
            if (btnText) btnText.textContent = 'Analyzing...';
            if (btnLoader) btnLoader.classList.remove('hidden');
            if (btnIcon) btnIcon.classList.add('hidden');
            calculateBtn.disabled = true;
        } else {
            if (btnText) btnText.textContent = 'Analyze Impact';
            if (btnLoader) btnLoader.classList.add('hidden');
            if (btnIcon) btnIcon.classList.remove('hidden');
            calculateBtn.disabled = false;
        }
    }

    function revealResults() {
        if (emptyState) emptyState.classList.add('hidden');
        if (resultsGrid) {
            resultsGrid.classList.remove('hidden');
            // Stagger card animation
            resultsGrid.querySelectorAll('.result-card').forEach((card, i) => {
                card.style.animationDelay = `${i * 0.07}s`;
                card.style.animation = 'none';
                void card.offsetWidth; // force reflow
                card.style.animation = '';
            });
        }
    }

    function shakeBtn() {
        calculateBtn.style.animation = 'none';
        void calculateBtn.offsetWidth;
        calculateBtn.style.animation = 'shake 0.4s ease';
    }

    function showInlineError(msg) {
        let errEl = document.getElementById('calcError');
        if (!errEl) {
            errEl = document.createElement('p');
            errEl.id = 'calcError';
            errEl.setAttribute('role', 'alert');
            errEl.style.cssText = 'font-size:.9rem;color:#f74747;margin-top:.75rem;text-align:center;font-weight:500;';
            calculateBtn.parentNode.insertBefore(errEl, calculateBtn.nextSibling);
        }
        errEl.textContent = msg;
        setTimeout(() => { if (errEl) errEl.textContent = ''; }, 4000);
    }

    /* -----------------------------------------------
       TIME COST UPDATE
    ----------------------------------------------- */
    function updateTimeCost(hours, days, percent) {
        const timeVal = document.getElementById('timeValue');
        const timeDays = document.getElementById('timeValueDays');
        const timeBar = document.getElementById('timeCostBar');

        if (timeVal) {
            timeVal.innerHTML = `${hours.toFixed(1)} <span style="font-size:1rem;font-weight:500;color:var(--text-muted)">hrs</span>`;
        }

        if (timeDays) {
            if (days >= 1) {
                timeDays.textContent = `≈ ${days.toFixed(1)} full working days`;
            } else {
                timeDays.textContent = 'Less than one working day';
            }
        }

        if (timeBar) {
            const barWidth = Math.min(percent * 1.5, 100);
            setTimeout(() => { timeBar.style.width = `${barWidth}%`; }, 200);
        }
    }

    /* -----------------------------------------------
       RISK GAUGE UPDATE
    ----------------------------------------------- */
    function updateRiskGauge(percent) {
        const needle = document.getElementById('gaugeNeedle');
        const statusText = document.getElementById('riskStatus');
        const riskPct = document.getElementById('riskPercent');

        // Map percent (0-100+) to needle angle (-90° to +90°)
        const capped = Math.min(percent, 100);
        const angle = -90 + (capped / 100) * 180;

        let label, color;
        if (percent <= 15) {
            label = 'Safe ✓';
            color = 'var(--risk-safe)';
        } else if (percent <= 40) {
            label = 'Moderate ⚠';
            color = 'var(--risk-mod)';
        } else {
            label = 'High Risk ✕';
            color = 'var(--risk-high)';
        }

        if (needle) {
            setTimeout(() => {
                needle.setAttribute('transform', `rotate(${angle}, 100, 100)`);
                needle.style.stroke = color;
            }, 200);
        }

        if (statusText) {
            statusText.textContent = label;
            statusText.style.color = color;
        }

        if (riskPct) {
            riskPct.textContent = `${percent.toFixed(1)}% of monthly salary`;
        }
    }

    /* -----------------------------------------------
       OPPORTUNITY COST UPDATE
    ----------------------------------------------- */
    function updateOpportunityCost(fv, price, multiplier, fmt) {
        const oppVal = document.getElementById('oppValue');
        const oppComp = document.getElementById('oppComparison');

        if (oppVal) {
            animateValue(oppVal, 0, fv, 900, (v) =>
                new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)
            );
        }

        if (oppComp) {
            oppComp.textContent = `${multiplier.toFixed(2)}× your original spend`;
        }
    }

    function animateValue(el, start, end, duration, formatter) {
        const range = end - start;
        const startTime = performance.now();

        function step(now) {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
            el.textContent = formatter(start + range * eased);
            if (progress < 1) requestAnimationFrame(step);
        }

        requestAnimationFrame(step);
    }

    /* -----------------------------------------------
       AI ADVICE UPDATE
    ----------------------------------------------- */
    function updateAdvice(hours, percent, fv, price, fmt) {
        const adviceEl = document.getElementById('aiAdvice');
        if (!adviceEl) return;

        const safeFv = fmt.format(fv);
        const safePrice = fmt.format(price);

        let advice = '';

        if (percent > 40) {
            advice = `🚨 <strong>Caution:</strong> This purchase consumes <strong>${percent.toFixed(1)}%</strong> of your monthly income — a significant financial strain. You're trading <strong>${hours.toFixed(1)} hours</strong> of your professional life for this item. The opportunity cost is extraordinary: the same amount invested today would compound to <strong>${safeFv}</strong> within a decade. Before proceeding, ask yourself: is this purchase truly aligned with your long-term financial vision? Consider deferring or seeking a lower-cost alternative.`;
        } else if (percent > 15) {
            advice = `⚠️ <strong>Think Twice:</strong> This is a moderate expense, consuming <strong>${percent.toFixed(1)}%</strong> of your income and costing you exactly <strong>${hours.toFixed(1)} working hours</strong>. While not alarming, consider whether the value derived from this purchase will genuinely outlast the effort it took to earn it. Investing <strong>${safePrice}</strong> instead would grow to <strong>${safeFv}</strong> in 10 years — a compelling alternative worth considering.`;
        } else {
            advice = `✅ <strong>Green Light:</strong> This purchase represents a low-risk allocation of just <strong>${percent.toFixed(1)}%</strong> of your income, costing <strong>${hours.toFixed(1)} working hours</strong>. Your budget can absorb this comfortably. However, even small amounts compound beautifully — <strong>${safePrice}</strong> invested today could grow to <strong>${safeFv}</strong> in 10 years. Spend mindfully, and when in doubt, invest the difference.`;
        }

        // Fade-in effect
        adviceEl.style.opacity = '0';
        adviceEl.innerHTML = advice;
        setTimeout(() => {
            adviceEl.style.transition = 'opacity 0.6s ease';
            adviceEl.style.opacity = '1';
        }, 100);
    }

    /* -----------------------------------------------
       GROWTH CHART UPDATE
    ----------------------------------------------- */
    function updateChart(principal, rate, years) {
        const ctx = document.getElementById('growthChart')?.getContext('2d');
        if (!ctx) return;

        const labels = [];
        const values = [];

        for (let i = 0; i <= years; i++) {
            labels.push(`Year ${i}`);
            values.push(parseFloat((principal * Math.pow(1 + rate, i)).toFixed(2)));
        }

        if (growthChartInst) {
            growthChartInst.destroy();
            growthChartInst = null;
        }

        Chart.defaults.color = '#7b8499';
        Chart.defaults.font.family = "'Outfit', system-ui, sans-serif";

        growthChartInst = new Chart(ctx, {
            type: 'line',
            data: {
                labels,
                datasets: [{
                    label: 'Investment Value ($)',
                    data: values,
                    borderColor: '#a371f7',
                    backgroundColor: (context) => {
                        const c = context.chart.ctx;
                        const g = c.createLinearGradient(0, 0, 0, 220);
                        g.addColorStop(0, 'rgba(163, 113, 247, 0.35)');
                        g.addColorStop(1, 'rgba(163, 113, 247, 0.0)');
                        return g;
                    },
                    borderWidth: 2.5,
                    pointBackgroundColor: '#5b9bff',
                    pointBorderColor: '#0d1320',
                    pointBorderWidth: 2,
                    pointRadius: 4,
                    pointHoverRadius: 7,
                    fill: true,
                    tension: 0.4
                }]
            },
            options: {
                animation: { duration: 900, easing: 'easeOutQuart' },
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: 'rgba(13, 19, 32, 0.97)',
                        titleColor: '#e8eaf0',
                        bodyColor: '#a371f7',
                        bodyFont: { weight: '700', size: 14, family: "'Outfit', sans-serif" },
                        titleFont: { size: 12, family: "'Outfit', sans-serif" },
                        borderColor: 'rgba(255,255,255,0.08)',
                        borderWidth: 1,
                        padding: 12,
                        displayColors: false,
                        cornerRadius: 10,
                        callbacks: {
                            label: (ctx) => {
                                const val = ctx.parsed.y;
                                return new Intl.NumberFormat('en-US', {
                                    style: 'currency',
                                    currency: 'USD',
                                    maximumFractionDigits: 0
                                }).format(val);
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
                        border: { display: false, dash: [4, 4] },
                        ticks: {
                            padding: 10,
                            callback: (v) => '$' + (v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v)
                        }
                    },
                    x: {
                        grid: { display: false, drawBorder: false },
                        border: { display: false },
                        ticks: { maxTicksLimit: 6, padding: 10 }
                    }
                },
                interaction: { intersect: false, mode: 'index' }
            }
        });
    }

});

/* -----------------------------------------------
   SHAKE ANIMATION (injected via CSS)
----------------------------------------------- */
const shakeStyle = document.createElement('style');
shakeStyle.textContent = `
@keyframes shake {
    0%, 100% { transform: translateX(0); }
    15%        { transform: translateX(-6px); }
    30%        { transform: translateX(6px); }
    45%        { transform: translateX(-5px); }
    60%        { transform: translateX(5px); }
    75%        { transform: translateX(-3px); }
    90%        { transform: translateX(3px); }
}

/* Scroll reveal */
.revealed {
    opacity: 1 !important;
    transform: translateY(0) !important;
}
`;
document.head.appendChild(shakeStyle);
