const app = {
    allPosts: [],
    currentTheme: 'light',
    tocObserver: null,
    converter: null, 
    pendingPostId: null, // 用於記錄被攔截準備打開的文章 ID

    async init() {
        this.initTheme();
        this.initGlobalEvents();
        this.initMeow();
        await this.runBootSequence(); 
        this.fetchPosts();
    },

    async runBootSequence() {
        return new Promise(resolve => {
            const username = localStorage.getItem('dick_username');
            const lang = localStorage.getItem('dick_lang');

            if (username && lang) {
                this.setupTranslation(lang);
                this.showWelcomeBack(username, lang, resolve);
            } else {
                document.getElementById('ob-disclaimer').classList.add('active');
                this.bootResolve = resolve; 
            }
        });
    },

    acceptDisclaimer() {
        const disclaimer = document.getElementById('ob-disclaimer');
        if (disclaimer) disclaimer.classList.remove('active');
        setTimeout(() => {
            const setup = document.getElementById('ob-setup');
            if (setup) setup.classList.add('active');
        }, 800);
    },

    submitOnboarding() {
        const username = document.getElementById('ob-username').value.trim();
        const lang = document.getElementById('ob-lang').value;
        
        if (!username) {
            alert('Please enter your identifier.');
            return;
        }

        localStorage.setItem('dick_username', username);
        localStorage.setItem('dick_lang', lang);
        this.setupTranslation(lang);

        document.getElementById('ob-setup').classList.remove('active');
        setTimeout(() => {
            const loading = document.getElementById('ob-loading');
            const loadingText = document.getElementById('ob-loading-text');
            loadingText.innerText = lang === 'zh-CN' ? 'loading...' : 'loading...';
            loading.classList.add('active');

            setTimeout(() => {
                document.getElementById('onboarding').classList.add('hide');
                if (this.bootResolve) this.bootResolve();
            }, 1800);
        }, 800);
    },

    showWelcomeBack(username, lang, resolve) {
        const welcome = document.getElementById('ob-welcome');
        const welcomeText = document.getElementById('ob-welcome-text');
        
        welcomeText.innerText = lang === 'zh-CN' ? `Welcome back，${username}` : `Welcome back，${username}`;
        welcome.classList.add('active');

        setTimeout(() => {
            welcome.classList.remove('active');
            setTimeout(() => {
                const loading = document.getElementById('ob-loading');
                const loadingText = document.getElementById('ob-loading-text');
                loadingText.innerText = lang === 'zh-CN' ? 'loading...' : 'loading...';
                loading.classList.add('active');

                setTimeout(() => {
                    document.getElementById('onboarding').classList.add('hide');
                    resolve();
                }, 1500);
            }, 800);
        }, 2000);
    },

    setupTranslation(lang) {
        try {
            if (typeof OpenCC === 'undefined') return;
            if (lang === 'zh-CN') {
                this.converter = OpenCC.Converter({ from: 'tw', to: 'cn' });
            } else if (lang === 'zh-TW') {
                this.converter = OpenCC.Converter({ from: 'cn', to: 'tw' });
            }
        } catch (e) {
            console.warn("OpenCC translation init failed", e);
        }
    },

    t(text) {
        if (!text || !this.converter) return text;
        return this.converter(text);
    },

    initTheme() {
        const savedTheme = localStorage.getItem('theme') || 'light';
        this.setTheme(savedTheme);
    },
    
    toggleTheme() {
        this.setTheme(this.currentTheme === 'light' ? 'dark' : 'light');
    },
    
    setTheme(theme) {
        this.currentTheme = theme;
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
        const btn = document.getElementById('themeToggle');
        if (btn) btn.innerText = theme === 'light' ? '🌙' : '☀️';
    },

    initGlobalEvents() {
        window.addEventListener('click', (e) => {
            const menu = document.getElementById('moreMenuContainer');
            if (menu && !menu.contains(e.target)) menu.classList.remove('active');

            const mobileContainer = document.querySelector('.mobile-sort-container');
            if (mobileContainer && !mobileContainer.contains(e.target)) {
                mobileContainer.classList.remove('active');
            }
        });
    },

    toggleMoreMenu(event) {
        event.stopPropagation();
        const container = document.getElementById('moreMenuContainer');
        if (container) container.classList.toggle('active');
    },

    toggleMobileSidebar(event) {
        if (event) event.stopPropagation();
        
        const container = document.querySelector('.mobile-sort-container');
        const drawerContent = document.getElementById('mobileDrawerContent');
        if (!container || !drawerContent) return;

        if (!container.classList.contains('active')) {
            const homeView = document.getElementById('homeView');
            let activeSidebar = (homeView && !homeView.classList.contains('hidden')) 
                ? document.querySelector('.home-sidebar') 
                : document.querySelector('.post-sidebar');
            
            if (activeSidebar) {
                drawerContent.innerHTML = activeSidebar.innerHTML;
            }
        }
        
        container.classList.toggle('active');
    },

    closeMobileSidebar() {
        const container = document.querySelector('.mobile-sort-container');
        if (container) container.classList.remove('active');
    },

    async fetchPosts() {
        this.showLoader();
        try {
            const response = await fetch('/api/posts');
            if (!response.ok) throw new Error('Network error');
            this.allPosts = await response.json();
            
            // 直接渲染所有文章
            this.renderHomeFeed(this.allPosts);
            this.renderHomeSidebar();
            
            const homeView = document.getElementById('homeView');
            setTimeout(() => {
                if (homeView) homeView.classList.add('fade-enter-active');
                this.hideLoader();
            }, 100); 

        } catch (error) {
            console.error("Fetch Posts Error: ", error);
            const feed = document.getElementById('postFeed');
            if (feed) feed.innerHTML = '<p class="text-center">System Offline. Check connection.</p>';
            this.hideLoader();
        }
    },

    renderHomeFeed(posts) {
        const feed = document.getElementById('postFeed');
        if (!feed) return;
        
        if (posts.length === 0) {
            feed.innerHTML = `
                <div class="error-state glass-card" style="margin-top: 0; min-height: 40vh; box-shadow: none; background: transparent; border: none;">
                    <img src="/assets/img/error-fox.svg" alt="No Data" class="error-img" draggable="false" oncontextmenu="return false;">
                    <p class="error-text art-font" style="font-size: 1.2rem; color: var(--text-muted);">
                        ${this.t('No articles available.')}
                    </p>
                </div>
            `;
            return;
        }

        feed.innerHTML = posts.map(post => `
            <article class="post-card glass-card" onclick="app.openPost('${post.id}')">
                <div class="card-meta">${this.t(post.author)} · ${new Date(post.date).toLocaleDateString()}</div>
                <h2 class="card-title art-font">${this.t(post.title)}</h2>
                <p class="card-summary">${this.t(post.summary)}</p>
                <div>${post.tags.map(tag => `<span class="tag-badge">#${this.t(tag)}</span>`).join('')}</div>
            </article>
        `).join('');
    },

    renderHomeSidebar() {
        const tagCloud = document.getElementById('homeTagCloud');
        const authorCloud = document.getElementById('homeAuthorCloud');
        if (tagCloud) {
            const tags = [...new Set(this.allPosts.flatMap(p => p.tags))];
            tagCloud.innerHTML = tags.map(tag => `<span onclick="app.filterByTag('${tag}')">#${this.t(tag)}</span>`).join('');
        }
        if (authorCloud) {
            const authors = [...new Set(this.allPosts.map(p => p.author))];
            authorCloud.innerHTML = authors.map(author => `<span onclick="app.filterByAuthor('${author}')">@${this.t(author)}</span>`).join('');
        }
    },

    // 核心邏輯：攔截文章點擊 (強制每次都彈出)
    async openPost(id) {
        this.closeMobileSidebar(); 
        
        const targetPost = this.allPosts.find(p => p.id === id);
        
        // 只要是隱藏文章，無條件彈出警告框
        if (targetPost && targetPost.isHidden) {
            this.pendingPostId = id;
            document.getElementById('nsfw-modal').classList.remove('hide');
            return; // 暫停打開流程
        }
        
        // 執行正常的打開流程
        this.executeOpenPost(id);
    },

    // 獨立的打開文章方法
    async executeOpenPost(id) {
        this.showLoader();
        
        const gridLayout = document.getElementById('postGridLayout');
        const errorState = document.getElementById('errorState');
        const postView = document.getElementById('postView');
        const homeView = document.getElementById('homeView');
        
        if (errorState) errorState.classList.add('hidden');
        if (gridLayout) gridLayout.classList.remove('hidden');

        try {
            const response = await fetch(`/api/posts/${id}`);
            if (!response.ok) throw new Error('Network response was not ok'); 
            
            const post = await response.json();
            const postIndex = this.allPosts.findIndex(p => p.id === id);

            if (!post.content || post.content.trim() === '') {
                throw new Error('Article exists but content is empty');
            }

            const header = document.getElementById('postHeader');
            if (header) {
                header.innerHTML = `
                    <div class="meta" style="margin-bottom:12px;">${post.tags.map(tag => `<span style="margin-right:8px">#${this.t(tag)}</span>`).join('')}</div>
                    <h1 class="art-font">${this.t(post.title)}</h1>
                    <div class="meta">${this.t(post.author)} · ${new Date(post.date).toLocaleDateString()}</div>`;
            }
            
            const contentDiv = document.getElementById('postContent');
            if (contentDiv) contentDiv.innerHTML = this.t(post.content);

            this.generateTableOfContents(contentDiv);
            this.setupSidebarLinks(postIndex);

            homeView.classList.add('hidden');
            homeView.classList.remove('fade-enter-active');
            postView.classList.remove('hidden');
            postView.classList.add('fade-enter');
            
            if (window.Prism) Prism.highlightAll();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            
            setTimeout(() => {
                postView.classList.add('fade-enter-active');
                this.checkRestriction(); 
                this.hideLoader();
            }, 300);

        } catch (error) {
            console.warn("View Fallback Triggered:", error.message);
            
            if (gridLayout) gridLayout.classList.add('hidden');
            if (errorState) errorState.classList.remove('hidden');
            
            if (homeView) {
                homeView.classList.add('hidden');
                homeView.classList.remove('fade-enter-active');
            }
            if (postView) {
                postView.classList.remove('hidden');
                requestAnimationFrame(() => {
                    postView.classList.add('fade-enter-active');
                });
            }
            
            window.scrollTo({ top: 0, behavior: 'smooth' });
            this.hideLoader();
        }
    },

    // 處理 18+ 警告按鈕點擊 (不再記錄記憶)
    agreeNsfw() {
        document.getElementById('nsfw-modal').classList.add('hide');
        
        if (this.pendingPostId) {
            this.executeOpenPost(this.pendingPostId);
            this.pendingPostId = null;
        }
    },

    declineNsfw() {
        document.getElementById('nsfw-modal').classList.add('hide');
        this.pendingPostId = null;
    },

    async checkRestriction() {
        const boundary = document.getElementById('restricted-boundary');
        if (!boundary) return;
        try {
            const res = await fetch('https://ipapi.co/json/');
            const data = await res.json();
            if (data.country_code === 'CN') this.applyBlur(boundary);
        } catch (e) {
            console.warn("Geofence check bypassed.");
        }
    },

    applyBlur(boundary) {
        const container = document.createElement('div');
        container.className = 'restricted-container';
        const wrapper = document.createElement('div');
        wrapper.className = 'restricted-blur-zone';
        while (boundary.nextSibling) wrapper.appendChild(boundary.nextSibling);
        const overlay = document.createElement('div');
        overlay.className = 'restricted-overlay';
        
        const warningTitle = this.t('我們依照中國大陸法律法規移除了一些內容。');
        
        overlay.innerHTML = `<div class="restricted-msg"><p>${warningTitle}</p><p style="margin-top:20px; font-style:italic; font-size:0.95rem;">Thoughts have no boundaries, truth is unobservable; <br> To our friends in Mainland China: May we meet again in the Data Tower, VY 73!</p></div>`;
        container.appendChild(wrapper);
        container.appendChild(overlay);
        boundary.parentNode.appendChild(container);
    },

    goHome() {
        this.closeMobileSidebar(); 
        this.showLoader();
        const postView = document.getElementById('postView');
        const homeView = document.getElementById('homeView');
        if (postView) postView.classList.remove('fade-enter-active');
        setTimeout(() => {
            if (postView) postView.classList.add('hidden');
            if (homeView) homeView.classList.remove('hidden');
            const input = document.getElementById('searchInput');
            if (input) input.value = '';
            
            this.renderHomeFeed(this.allPosts);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            requestAnimationFrame(() => {
                if (homeView) homeView.classList.add('fade-enter-active');
                this.hideLoader();
            });
        }, 300);
        if(this.tocObserver) this.tocObserver.disconnect();
    },

    generateTableOfContents(contentDiv) {
        const headings = contentDiv.querySelectorAll('h2, h3');
        const tocList = document.getElementById('tocList');
        const tocWidget = document.getElementById('tocWidget');
        if (!tocList || !tocWidget) return;
        tocList.innerHTML = '';
        if (!headings.length) { tocWidget.classList.add('hidden'); return; }
        tocWidget.classList.remove('hidden');
        if (this.tocObserver) this.tocObserver.disconnect();
        this.tocObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    document.querySelectorAll('.toc-list a').forEach(a => a.classList.remove('active'));
                    const links = document.querySelectorAll(`.toc-list a[href="#${entry.target.id}"]`);
                    links.forEach(link => link.classList.add('active'));
                }
            });
        }, { rootMargin: "0px 0px -70% 0px" });
        headings.forEach((h, i) => {
            h.id = `h-${i}`;
            const li = document.createElement('li');
            const a = document.createElement('a');
            a.href = `#${h.id}`; a.textContent = h.textContent; 
            a.onclick = (e) => { 
                e.preventDefault(); 
                h.scrollIntoView({ behavior: 'smooth' }); 
                this.closeMobileSidebar(); 
            };
            if (h.tagName.toLowerCase() === 'h3') a.classList.add('toc-h3');
            li.appendChild(a); tocList.appendChild(li); this.tocObserver.observe(h);
        });
    },

    setupSidebarLinks(idx) {
        if (this.allPosts.length === 0) return;
        
        const nextLink = document.getElementById('nextPostLink');
        const recLink = document.getElementById('dailyRecLink');
        
        if (nextLink) {
            const next = this.allPosts[(idx + 1) % this.allPosts.length];
            nextLink.innerHTML = `<a href="javascript:void(0)" class="sidebar-link" onclick="app.openPost('${next.id}')">${this.t(next.title)}</a>`;
        }
        if (recLink) {
            let rIdx = Math.floor(Math.random() * this.allPosts.length);
            if (rIdx === idx && this.allPosts.length > 1) rIdx = (rIdx + 1) % this.allPosts.length;
            const rec = this.allPosts[rIdx];
            recLink.innerHTML = `<a href="javascript:void(0)" class="sidebar-link" onclick="app.openPost('${rec.id}')">${this.t(rec.title)}</a>`;
        }
    },

    filterByTag(t) { 
        this.closeMobileSidebar(); 
        const input = document.getElementById('searchInput');
        if (input) { input.value = `#${t}`; this.handleSearch(); }
    },
    filterByAuthor(a) { 
        this.closeMobileSidebar(); 
        const input = document.getElementById('searchInput');
        if (input) { input.value = `@${a}`; this.handleSearch(); }
    },

    handleSearch() {
        const input = document.getElementById('searchInput');
        if (!input) return;
        const q = input.value.toLowerCase().trim();
        
        const f = this.allPosts.filter(p => {
            if (q.startsWith('#')) return p.tags.some(t => this.t(t).toLowerCase() === q.slice(1));
            if (q.startsWith('@')) return this.t(p.author).toLowerCase() === q.slice(1);
            return `${this.t(p.title)} ${this.t(p.summary)}`.toLowerCase().includes(q);
        });
        this.renderHomeFeed(f);
    },

    initMeow() {
        document.addEventListener('mouseover', (e) => {
            if (e.target.classList.contains('meow-target') && !e.target.classList.contains('meow-away')) {
                const el = e.target;
                el.innerText = '喵！'; 
                el.style.fontSize = '3rem';
                el.style.fontWeight = 'bold';
                el.style.fontFamily = '"Playfair Display", serif';
                setTimeout(() => {
                    el.classList.add('meow-away');
                    setTimeout(() => el.style.display = 'none', 800);
                }, 500);
            }
        });
    },

    showLoader() {
        const loader = document.getElementById('loader');
        if (loader) { loader.classList.remove('hidden'); requestAnimationFrame(() => loader.style.opacity = '1'); }
    },
    hideLoader() {
        const loader = document.getElementById('loader');
        if (loader) { loader.style.opacity = '0'; setTimeout(() => loader.classList.add('hidden'), 500); }
    }
};

document.addEventListener('DOMContentLoaded', () => app.init());