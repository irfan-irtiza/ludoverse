// Cross-Platform PWA Install Component for Ludoverse
// Handles Android/Chrome native beforeinstallprompt, iOS Safari visual guide,
// dismissible first-visit welcome modal, and persistent floating Install App button.

(function() {
    const STORAGE_DISMISSED = 'ludo_pwa_welcome_dismissed';
    const STORAGE_INSTALLED = 'ludo_pwa_installed';

    let deferredPrompt = null;
    let mounted = false;

    function isStandalone() {
        return Boolean(
            (window.matchMedia && (
                window.matchMedia('(display-mode: standalone)').matches ||
                window.matchMedia('(display-mode: fullscreen)').matches
            )) ||
            window.navigator.standalone === true ||
            (typeof document.referrer === 'string' && document.referrer.startsWith('android-app://'))
        );
    }

    function isIOS() {
        const ua = navigator.userAgent || '';
        const isAppleTouch = /iPad|iPhone|iPod/i.test(ua);
        const isIpadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
        return (isAppleTouch || isIpadOS) && !window.MSStream;
    }

    function isInstalled() {
        if (isStandalone()) return true;
        try {
            return localStorage.getItem(STORAGE_INSTALLED) === 'true';
        } catch (e) {
            return false;
        }
    }

    function isWelcomeDismissed() {
        try {
            return localStorage.getItem(STORAGE_DISMISSED) === 'true';
        } catch (e) {
            return false;
        }
    }

    function setStoredFlag(key, value) {
        try {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
        } catch (e) {}
    }

    function playTap() {
        if (window.soundEngine) window.soundEngine.playClick();
    }

    function showToast(text, color = '#86EFAC') {
        if (window.ludoverseApp && window.ludoverseApp.game) {
            window.ludoverseApp.game.showMessage(text, color);
        }
    }

    function hasAnyOpenModal() {
        const modals = document.querySelectorAll('.modal-overlay');
        for (let i = 0; i < modals.length; i++) {
            if (modals[i].style.display === 'flex') return true;
        }
        return false;
    }

    function syncFloatingButton() {
        const btn = document.getElementById('pwaFloatingInstallBtn');
        if (!btn) return;
        btn.classList.toggle('hidden', isInstalled());
    }

    function openModal(id) {
        const el = document.getElementById(id);
        if (el) el.style.display = 'flex';
    }

    function closeModal(id) {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    }

    function dismissWelcome(markStored = true) {
        if (markStored) setStoredFlag(STORAGE_DISMISSED, 'true');
        closeModal('pwaWelcomeModal');
    }

    function closeModals() {
        const welcome = document.getElementById('pwaWelcomeModal');
        if (welcome && welcome.style.display === 'flex') {
            dismissWelcome(true);
        }
        closeModal('pwaIosGuideModal');
    }

    function populateGuideModal(forIOS) {
        const titleEl = document.getElementById('pwaGuideTitle');
        const subEl = document.getElementById('pwaGuideSub');
        const stepsEl = document.getElementById('pwaGuideSteps');
        if (!titleEl || !subEl || !stepsEl) return;

        if (forIOS) {
            titleEl.innerHTML = 'ADD TO <span>HOME SCREEN</span>';
            subEl.textContent = 'Install Ludoverse on Safari for iOS';
            stepsEl.innerHTML = `
                <div class="pwa-guide-step">
                    <div class="pwa-step-icon" aria-hidden="true">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path><polyline points="16 6 12 2 8 6"></polyline><line x1="12" y1="2" x2="12" y2="15"></line></svg>
                    </div>
                    <div class="pwa-step-copy">
                        <div class="pwa-step-num">Step 1</div>
                        <div class="pwa-step-text">Tap the <strong>Share</strong> button in Safari&rsquo;s toolbar.</div>
                    </div>
                </div>
                <div class="pwa-guide-step">
                    <div class="pwa-step-icon" aria-hidden="true">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"></rect><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
                    </div>
                    <div class="pwa-step-copy">
                        <div class="pwa-step-num">Step 2</div>
                        <div class="pwa-step-text">Scroll down and select <strong>Add to Home Screen</strong>.</div>
                    </div>
                </div>
                <div class="pwa-guide-step">
                    <div class="pwa-step-icon" aria-hidden="true">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><polyline points="8.5 12.5 11 15 15.5 9.5"></polyline></svg>
                    </div>
                    <div class="pwa-step-copy">
                        <div class="pwa-step-num">Step 3</div>
                        <div class="pwa-step-text">Tap <strong>Add</strong> in the top-right corner to launch fullscreen.</div>
                    </div>
                </div>
            `;
        } else {
            titleEl.innerHTML = 'INSTALL <span>LUDOVERSE</span>';
            subEl.textContent = 'Add Ludoverse to your device';
            stepsEl.innerHTML = `
                <div class="pwa-guide-step">
                    <div class="pwa-step-icon" aria-hidden="true">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="1.5" fill="currentColor"></circle><circle cx="12" cy="12" r="1.5" fill="currentColor"></circle><circle cx="12" cy="19" r="1.5" fill="currentColor"></circle></svg>
                    </div>
                    <div class="pwa-step-copy">
                        <div class="pwa-step-num">Step 1</div>
                        <div class="pwa-step-text">Open your browser&rsquo;s menu in the toolbar.</div>
                    </div>
                </div>
                <div class="pwa-guide-step">
                    <div class="pwa-step-icon" aria-hidden="true">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"></rect><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
                    </div>
                    <div class="pwa-step-copy">
                        <div class="pwa-step-num">Step 2</div>
                        <div class="pwa-step-text">Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</div>
                    </div>
                </div>
                <div class="pwa-guide-step">
                    <div class="pwa-step-icon" aria-hidden="true">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><polyline points="8.5 12.5 11 15 15.5 9.5"></polyline></svg>
                    </div>
                    <div class="pwa-step-copy">
                        <div class="pwa-step-num">Step 3</div>
                        <div class="pwa-step-text">Confirm installation to play offline without browser bars.</div>
                    </div>
                </div>
            `;
        }
    }

    async function handleInstallClick() {
        playTap();

        if (isIOS()) {
            dismissWelcome(true);
            populateGuideModal(true);
            openModal('pwaIosGuideModal');
            return;
        }

        if (deferredPrompt) {
            const promptEvent = deferredPrompt;
            deferredPrompt = null;
            try {
                await promptEvent.prompt();
                const choice = await promptEvent.userChoice;
                if (choice && choice.outcome === 'accepted') {
                    setStoredFlag(STORAGE_INSTALLED, 'true');
                    dismissWelcome(true);
                    syncFloatingButton();
                    showToast('Ludoverse installed', '#86EFAC');
                }
            } catch (e) {
                populateGuideModal(false);
                openModal('pwaIosGuideModal');
            }
            return;
        }

        // Fallback when native prompt has not fired (e.g., Firefox, Incognito, or cooldown)
        dismissWelcome(true);
        populateGuideModal(false);
        openModal('pwaIosGuideModal');
    }

    function buildUI() {
        if (mounted) return;
        mounted = true;

        // 1. Persistent Floating 'Install App' Button
        const floatingBtn = document.createElement('button');
        floatingBtn.type = 'button';
        floatingBtn.id = 'pwaFloatingInstallBtn';
        floatingBtn.className = 'pwa-floating-btn hidden';
        floatingBtn.setAttribute('aria-label', 'Install App');
        floatingBtn.innerHTML = `
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="7 10 12 15 17 10"></polyline>
                <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
            <span>Install App</span>
        `;
        floatingBtn.addEventListener('click', handleInstallClick);

        // 2. Dismissible First-Visit Welcome Modal
        const welcomeModal = document.createElement('div');
        welcomeModal.id = 'pwaWelcomeModal';
        welcomeModal.className = 'modal-overlay pwa-modal-overlay';
        welcomeModal.setAttribute('role', 'dialog');
        welcomeModal.setAttribute('aria-modal', 'true');
        welcomeModal.setAttribute('aria-labelledby', 'pwaWelcomeTitle');
        welcomeModal.innerHTML = `
            <div class="modal-card pwa-modal-card">
                <button type="button" id="pwaWelcomeCloseBtn" class="pwa-modal-close" aria-label="Close">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
                <div class="logo-medallion pwa-welcome-logo">
                    <img src="logo.png?v=logo2" alt="Ludoverse Logo">
                </div>
                <div id="pwaWelcomeTitle" class="branding-title modal-title-sm">INSTALL <span>LUDOVERSE</span></div>
                <p class="modal-desc pwa-welcome-sub">Add Ludoverse to your home screen for the complete classic tabletop experience.</p>
                <div class="pwa-benefits">
                    <div class="pwa-benefit-item">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                        <span>Fullscreen play without browser bars</span>
                    </div>
                    <div class="pwa-benefit-item">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                        <span>Instant home-screen launch</span>
                    </div>
                    <div class="pwa-benefit-item">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                        <span>Full offline Solo and Pass &amp; Play support</span>
                    </div>
                </div>
                <div class="modal-actions">
                    <button type="button" id="pwaWelcomeInstallBtn" class="btn-prime">Install App</button>
                    <button type="button" id="pwaWelcomeDismissBtn" class="btn-secondary pwa-not-now-btn">Not Now</button>
                </div>
            </div>
        `;

        // 3. Visual iOS Safari / Fallback Instruction Guide Modal
        const guideModal = document.createElement('div');
        guideModal.id = 'pwaIosGuideModal';
        guideModal.className = 'modal-overlay pwa-modal-overlay';
        guideModal.setAttribute('role', 'dialog');
        guideModal.setAttribute('aria-modal', 'true');
        guideModal.setAttribute('aria-labelledby', 'pwaGuideTitle');
        guideModal.innerHTML = `
            <div class="modal-card pwa-modal-card">
                <button type="button" id="pwaGuideCloseBtn" class="pwa-modal-close" aria-label="Close">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
                <div id="pwaGuideTitle" class="branding-title modal-title-sm">ADD TO <span>HOME SCREEN</span></div>
                <p id="pwaGuideSub" class="modal-desc pwa-welcome-sub">Install Ludoverse on Safari for iOS</p>
                <div id="pwaGuideSteps" class="pwa-guide-steps"></div>
                <button type="button" id="pwaGuideDoneBtn" class="btn-prime">Got It</button>
            </div>
        `;

        document.body.appendChild(floatingBtn);
        document.body.appendChild(welcomeModal);
        document.body.appendChild(guideModal);

        // Modal event wiring
        document.getElementById('pwaWelcomeCloseBtn').addEventListener('click', () => {
            playTap();
            dismissWelcome(true);
        });
        document.getElementById('pwaWelcomeDismissBtn').addEventListener('click', () => {
            playTap();
            dismissWelcome(true);
        });
        document.getElementById('pwaWelcomeInstallBtn').addEventListener('click', handleInstallClick);
        welcomeModal.addEventListener('click', (e) => {
            if (e.target === welcomeModal) {
                playTap();
                dismissWelcome(true);
            }
        });

        document.getElementById('pwaGuideCloseBtn').addEventListener('click', () => {
            playTap();
            closeModal('pwaIosGuideModal');
        });
        document.getElementById('pwaGuideDoneBtn').addEventListener('click', () => {
            playTap();
            closeModal('pwaIosGuideModal');
        });
        guideModal.addEventListener('click', (e) => {
            if (e.target === guideModal) {
                playTap();
                closeModal('pwaIosGuideModal');
            }
        });

        syncFloatingButton();

        // Auto-show welcome modal on first visit when not installed
        if (!isInstalled() && !isWelcomeDismissed()) {
            setTimeout(() => {
                const gameActive = !!(window.ludoverseApp && window.ludoverseApp.game && window.ludoverseApp.game.gameActive);
                if (!isInstalled() && !isWelcomeDismissed() && !gameActive && !hasAnyOpenModal()) {
                    openModal('pwaWelcomeModal');
                }
            }, 900);
        }
    }

    // Capture native install prompt early before DOMContentLoaded
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        // Browser firing beforeinstallprompt proves app is not currently installed
        setStoredFlag(STORAGE_INSTALLED, null);
        syncFloatingButton();
    });

    window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
        setStoredFlag(STORAGE_INSTALLED, 'true');
        setStoredFlag(STORAGE_DISMISSED, 'true');
        closeModals();
        syncFloatingButton();
        showToast('Ludoverse installed', '#86EFAC');
    });

    if (window.matchMedia) {
        ['(display-mode: standalone)', '(display-mode: fullscreen)'].forEach((q) => {
            const mq = window.matchMedia(q);
            const onChange = () => syncFloatingButton();
            if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
            else if (typeof mq.addListener === 'function') mq.addListener(onChange);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', buildUI);
    } else {
        buildUI();
    }

    window.pwaInstall = {
        isStandalone,
        isIOS,
        isInstalled,
        hasDeferredPrompt: () => !!deferredPrompt,
        openWelcome: () => openModal('pwaWelcomeModal'),
        closeModals,
        triggerInstall: handleInstallClick
    };
})();
