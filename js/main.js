/* =============================================
   OpenAssets — Main JavaScript
   Adobe CEP Panel (Node.js + Browser)
   ============================================= */

// ---- CEP & Node.js modules ----
let csInterface;
try {
    csInterface = new CSInterface();
} catch (e) {
    // Running outside of CEP (e.g., in a browser for testing)
    csInterface = null;
}

let fs, path, os, https, http;
try {
    fs = require('fs');
    path = require('path');
    os = require('os');
    https = require('https');
    http = require('http');
} catch (e) {
    // Running in normal browser - Node modules not available
    console.log('Node.js modules not available — running in browser mode');
}

// =============================================
// STATE
// =============================================
const state = {
    category: 'photos',
    query: '',
    page: 1,
    sort: 'relevant',
    isFetching: false,
    hasMore: true,
    currentView: 'search',    // 'search' | 'bgremover' | 'favorites'
    favorites: JSON.parse(localStorage.getItem('oa_favorites') || '[]'),
    downloads: [],
    activeDownloads: 0,
    maxParallel: 3,
    previewItem: null,
    audioPlaying: null,
};

// =============================================
// DOM REFERENCES
// =============================================
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const els = {
    categorySelect: $('#categorySelect'),
    searchInput: $('#searchInput'),
    searchBtn: $('#searchBtn'),
    sortSelect: $('#sortSelect'),
    resultsGrid: $('#resultsGrid'),
    welcomeState: $('#welcomeState'),
    loader: $('#loader'),
    loaderText: $('#loaderText'),
    catTabs: $$('.cat-tab'),
    welcomeChips: $$('.welcome-cat-chip'),

    // Modal
    previewModal: $('#previewModal'),
    modalClose: $('#modalClose'),
    modalImage: $('#modalImage'),
    modalVideo: $('#modalVideo'),
    modalAudio: $('#modalAudio'),
    modalTitle: $('#modalTitle'),
    modalDetails: $('#modalDetails'),
    modalTags: $('#modalTags'),
    modalDownload: $('#modalDownload'),
    modalRemoveBg: $('#modalRemoveBg'),

    // Download panel
    downloadPanel: $('#downloadPanel'),
    downloadPanelClose: $('#downloadPanelClose'),
    downloadList: $('#downloadList'),
    downloadCount: $('#downloadCount'),

    // Bottom bar
    bottomDownloads: $('#bottomDownloads'),
    bottomFavorites: $('#bottomFavorites'),
    favCount: $('#favCount'),

    // BG Remover
    bgRemoverView: $('#bgRemoverView'),
    bgrDropzone: $('#bgrDropzone'),
    bgrFileInput: $('#bgrFileInput'),
    bgrProcessing: $('#bgrProcessing'),
    bgrStatus: $('#bgrStatus'),
    bgrPreview: $('#bgrPreview'),
    bgrOriginal: $('#bgrOriginal'),
    bgrResult: $('#bgrResult'),
    bgrSaveBtn: $('#bgrSaveBtn'),
    bgrImportBtn: $('#bgrImportBtn'),
    bgrNewBtn: $('#bgrNewBtn'),

    // Favorites
    favoritesView: $('#favoritesView'),
    favoritesGrid: $('#favoritesGrid'),
    clearFavoritesBtn: $('#clearFavoritesBtn'),

    // Toast
    toastContainer: $('#toastContainer'),

    // Audio
    audioPlayer: $('#audioPreviewPlayer'),

    // Pagination
    paginationControls: $('#paginationControls'),
    prevPageBtn: $('#prevPageBtn'),
    nextPageBtn: $('#nextPageBtn'),
    pageInfo: $('#pageInfo'),
};

// =============================================
// INIT
// =============================================
function init() {
    setupEventListeners();
    updateFavCount();
    
    // Automatically load default feed on startup
    triggerSearch();
}

function setupEventListeners() {
    // Search
    els.searchBtn.addEventListener('click', () => triggerSearch());
    els.searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') triggerSearch();
    });

    // Category dropdown
    els.categorySelect.addEventListener('change', (e) => {
        setCategory(e.target.value);
    });

    // Sort
    els.sortSelect.addEventListener('change', () => {
        if (state.query) triggerSearch();
    });

    // Quick tabs
    els.catTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const cat = tab.dataset.category;
            if (cat === 'bgremover') {
                switchView('bgremover');
            } else {
                setCategory(cat);
                switchView('search');
            }
        });
    });

    // Welcome chips
    els.welcomeChips.forEach(chip => {
        chip.addEventListener('click', () => {
            els.searchInput.value = chip.dataset.query;
            triggerSearch();
        });
    });

    // Pagination button handlers
    els.prevPageBtn.addEventListener('click', () => {
        if (state.page > 1 && !state.isFetching) {
            state.page--;
            performSearch(state.query, state.page, false);
        }
    });
    els.nextPageBtn.addEventListener('click', () => {
        if (state.hasMore && !state.isFetching) {
            state.page++;
            performSearch(state.query, state.page, false);
        }
    });

    // Modal
    els.modalClose.addEventListener('click', closeModal);
    els.previewModal.addEventListener('click', (e) => {
        if (e.target === els.previewModal) closeModal();
    });
    els.modalDownload.addEventListener('click', () => {
        if (state.previewItem) {
            downloadAndImport(state.previewItem);
            closeModal();
        }
    });
    els.modalRemoveBg.addEventListener('click', () => {
        if (state.previewItem && state.previewItem.thumb) {
            switchView('bgremover');
            closeModal();
            loadImageForBGRemoval(state.previewItem.thumb);
        }
    });

    // Download panel
    els.bottomDownloads.addEventListener('click', toggleDownloadPanel);
    els.downloadPanelClose.addEventListener('click', () => {
        els.downloadPanel.classList.remove('active');
    });

    // Favorites
    els.bottomFavorites.addEventListener('click', () => {
        switchView(state.currentView === 'favorites' ? 'search' : 'favorites');
    });
    els.clearFavoritesBtn.addEventListener('click', () => {
        state.favorites = [];
        saveFavorites();
        updateFavCount();
        renderFavorites();
        showToast('Favorites cleared', 'info');
    });

    // BG Remover
    els.bgrDropzone.addEventListener('click', () => els.bgrFileInput.click());
    els.bgrFileInput.addEventListener('change', (e) => {
        if (e.target.files[0]) handleBGRemoverFile(e.target.files[0]);
    });
    els.bgrDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        els.bgrDropzone.classList.add('dragover');
    });
    els.bgrDropzone.addEventListener('dragleave', () => {
        els.bgrDropzone.classList.remove('dragover');
    });
    els.bgrDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        els.bgrDropzone.classList.remove('dragover');
        if (e.dataTransfer.files[0]) handleBGRemoverFile(e.dataTransfer.files[0]);
    });
    els.bgrNewBtn.addEventListener('click', resetBGRemover);
    els.bgrSaveBtn.addEventListener('click', saveBGResult);
    els.bgrImportBtn.addEventListener('click', importBGResult);

    // Keyboard
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeModal();
            els.downloadPanel.classList.remove('active');
        }
    });

    // Audio player events
    els.audioPlayer.addEventListener('ended', () => {
        if (state.audioPlaying) {
            const card = document.querySelector(`.asset-card[data-id="${state.audioPlaying}"]`);
            if (card) card.classList.remove('playing');
            state.audioPlaying = null;
        }
    });
}

// =============================================
// VIEW SWITCHING
// =============================================
function switchView(view) {
    state.currentView = view;

    // Hide all views
    els.resultsGrid.style.display = view === 'search' ? '' : 'none';
    els.bgRemoverView.classList.toggle('active', view === 'bgremover');
    els.favoritesView.classList.toggle('active', view === 'favorites');
    els.loader.classList.add('hidden');

    // Show/hide pagination controls based on view
    if (els.paginationControls) {
        els.paginationControls.style.display = view === 'search' ? 'flex' : 'none';
    }

    // Update tabs
    els.catTabs.forEach(t => {
        t.classList.toggle('active', t.dataset.category === (view === 'bgremover' ? 'bgremover' : (view === 'favorites' ? '' : state.category)));
    });

    // Bottom bar
    els.bottomFavorites.classList.toggle('active', view === 'favorites');

    if (view === 'favorites') renderFavorites();
}

// =============================================
// CATEGORY
// =============================================
function setCategory(cat) {
    state.category = cat;
    els.categorySelect.value = cat;

    // Update tabs
    els.catTabs.forEach(t => t.classList.toggle('active', t.dataset.category === cat));

    // Update search placeholder
    const placeholders = {
        photos: 'Search photos...',
        videos: 'Search videos...',
        music: 'Search music...',
        sfx: 'Search sound effects...',
        anime: 'Search anime characters...',
        png: 'Search graphics...',
        movies: 'Search movies & series...',
        vfx: 'Search VFX & overlays...',
    };
    els.searchInput.placeholder = placeholders[cat] || 'Search assets...';

    // Always trigger search (even if query is empty) to load default feed
    triggerSearch();
}

// =============================================
// SEARCH
// =============================================
function triggerSearch() {
    const query = els.searchInput.value.trim();
    // Allow empty query to trigger default trending feed

    state.query = query;
    state.page = 1;
    state.hasMore = true;
    state.sort = els.sortSelect.value;

    // Clear grid
    els.resultsGrid.innerHTML = '';
    if (els.welcomeState) {
        els.welcomeState.remove();
        els.welcomeState = null;
    }

    switchView('search');
    performSearch(query, 1, false);
}

async function performSearch(query, page, append) {
    if (state.isFetching) return;
    state.isFetching = true;

    if (!append) showSkeletons();
    els.loader.classList.remove('hidden');
    els.loaderText.textContent = 'Loading...';

    // Disable pagination controls during search
    if (els.prevPageBtn) els.prevPageBtn.disabled = true;
    if (els.nextPageBtn) els.nextPageBtn.disabled = true;

    try {
        let results = [];
        const cat = state.category;

        if (cat === 'photos') {
            results = await searchUnsplash(query, page);
        } else if (cat === 'videos') {
            results = await searchWikimediaVideo(query, page);
        } else if (cat === 'music') {
            results = await searchInternetArchiveAudio(query, page, 'music');
        } else if (cat === 'sfx') {
            results = await searchInternetArchiveAudio(query, page, 'sfx');
        } else if (cat === 'anime') {
            results = await searchSafebooru(query, page);
        } else if (cat === 'png') {
            results = await searchWikimediaPNG(query, page);
        } else if (cat === 'movies') {
            results = await searchInternetArchiveMovies(query, page);
        } else if (cat === 'vfx') {
            results = await searchVFX(query, page);
        }

        if (results.length === 0) state.hasMore = false;
        renderResults(results, append);

    } catch (error) {
        console.error('Search Error:', error);
        if (!append) {
            els.resultsGrid.innerHTML = `
                <div class="empty-state" style="grid-column:1/-1">
                    <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" fill="none" width="48" height="48"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                    <h3>Something went wrong</h3>
                    <p>${error.message || 'Failed to load results. Please try again.'}</p>
                </div>`;
        }
        showToast('Search failed: ' + (error.message || 'Unknown error'), 'error');
    } finally {
        state.isFetching = false;
        els.loader.classList.add('hidden');

        // Update pagination UI state
        if (els.pageInfo) {
            els.pageInfo.textContent = `Page ${page}`;
            els.prevPageBtn.disabled = page <= 1;
            els.nextPageBtn.disabled = !state.hasMore;
        }
    }
}

// =============================================
// API MODULES (All without API keys!)
// =============================================

// Helper: Wikimedia Stock Photos
async function searchWikimediaPhotos(query, page) {
    const limit = 12;
    const offset = (page - 1) * limit;
    const searchQuery = query ? `${query} filetype:bitmap` : `Featured pictures filetype:bitmap`;
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(searchQuery)}&gsrnamespace=6&gsrlimit=${limit}&gsroffset=${offset}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=320&format=json&origin=*`;
    try {
        const res = await fetch(url);
        if (!res.ok) return [];
        const data = await res.json();
        let results = [];
        if (data.query && data.query.pages) {
            Object.values(data.query.pages).forEach(p => {
                const info = p.imageinfo?.[0];
                if (info && info.url) {
                    results.push({
                        id: 'wm_ph_' + p.pageid,
                        title: (p.title || '').replace('File:', '').replace(/\.[^.]+$/, ''),
                        thumb: info.thumburl || info.url,
                        url: info.url,
                        type: 'photo',
                        source: 'Wikimedia',
                        meta: `${info.width || '?'}×${info.height || '?'}`,
                        tags: [],
                    });
                }
            });
        }
        return results;
    } catch (e) {
        return [];
    }
}

// 1. Unsplash (internal napi) + Wikimedia merged (24 items total)
async function searchUnsplash(query, page) {
    const perPage = 12;
    let url;
    if (query) {
        url = `https://unsplash.com/napi/search/photos?query=${encodeURIComponent(query)}&per_page=${perPage}&page=${page}`;
    } else {
        url = `https://unsplash.com/napi/photos?page=${page}&per_page=${perPage}`;
    }
    
    try {
        const [unsplashRes, wikiResults] = await Promise.all([
            fetch(url).then(r => r.ok ? r.json() : null),
            searchWikimediaPhotos(query, page)
        ]);
        
        let unsplashResults = [];
        if (unsplashRes) {
            const items = query ? (unsplashRes.results || []) : (Array.isArray(unsplashRes) ? unsplashRes : []);
            unsplashResults = items.map(item => ({
                id: 'unsplash_' + item.id,
                title: item.alt_description || item.description || 'Photo',
                thumb: item.urls.small,
                url: item.urls.full,
                type: 'photo',
                source: 'Unsplash',
                meta: `${item.width}×${item.height}`,
                tags: (item.tags || []).map(t => t.title).slice(0, 5),
                author: item.user?.name || '',
            }));
        }
        return [...unsplashResults, ...wikiResults];
    } catch (e) {
        console.error('Unsplash combined fetch failed:', e);
        return searchWikimediaPhotos(query, page);
    }
}

// Helper: Wikimedia Commons — Video Direct
async function searchWikimediaVideoDirect(query, page) {
    const limit = 12;
    const offset = (page - 1) * limit;
    const searchQuery = query ? `${query} filetype:video` : `(timelapse OR drone OR cinematic OR animation OR loop) filetype:video`;
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(searchQuery)}&gsrnamespace=6&gsrlimit=${limit}&gsroffset=${offset}&prop=imageinfo&iiprop=url|mime|size|mediatype|derivatives&iiurlwidth=320&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Wikimedia search failed');
    const data = await res.json();
    let results = [];
    if (data.query && data.query.pages) {
        Object.values(data.query.pages).forEach(p => {
            const info = p.imageinfo?.[0];
            if (info && info.url) {
                let videoUrl = info.url;
                
                if (info.derivatives && info.derivatives.length > 0) {
                    const webmDeriv = info.derivatives.find(d => d.type === 'video/webm' || d.src?.endsWith('.webm'));
                    if (webmDeriv) {
                        videoUrl = webmDeriv.src;
                    }
                }
                
                if (videoUrl.toLowerCase().endsWith('.ogv')) {
                    const match = videoUrl.match(/(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([a-z0-9]\/[a-z0-9]{2})\/([^\/]+)$/i);
                    if (match) {
                        videoUrl = `${match[1]}/transcoded/${match[2]}/${match[3]}/${match[3]}.360p.webm`;
                    }
                }

                results.push({
                    id: 'wm_v_' + p.pageid,
                    title: (p.title || '').replace('File:', '').replace(/\.[^.]+$/, ''),
                    thumb: info.thumburl || info.url,
                    url: videoUrl,
                    type: 'video',
                    source: 'Wikimedia',
                    meta: info.mime || 'video',
                    tags: [],
                });
            }
        });
    }
    return results;
}

// Helper: Resolve direct media file from Internet Archive identifier
async function resolveInternetArchiveMedia(identifier, extensions = ['mp4', 'webm']) {
    try {
        const res = await fetch(`https://archive.org/metadata/${identifier}/files`);
        if (!res.ok) return null;
        const data = await res.json();
        if (data.result && data.result.length > 0) {
            const match = data.result.find(f => {
                const ext = f.name.split('.').pop().toLowerCase();
                return extensions.includes(ext);
            });
            if (match) {
                return `https://archive.org/download/${identifier}/${encodeURIComponent(match.name)}`;
            }
        }
    } catch (e) {
        console.warn('Error resolving IA media:', e);
    }
    return null;
}

// Helper: Internet Archive — Video
async function searchArchiveVideos(query, page) {
    const rows = 12;
    const q = query 
        ? `(${query}) AND mediatype:movies AND format:(mp4 OR webm)`
        : `mediatype:movies AND format:(mp4 OR webm) AND subject:(cinematic OR timelapse OR "stock footage" OR drone OR animation);`;
    const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=description&fl[]=downloads&fl[]=creator&output=json&rows=${rows}&page=${page}&sort[]=downloads+desc`;
    try {
        const res = await fetch(url);
        if (!res.ok) return [];
        const data = await res.json();
        
        return (data.response?.docs || []).map(doc => ({
            id: 'ia_v_' + doc.identifier,
            title: doc.title || doc.identifier,
            thumb: `https://archive.org/services/img/${doc.identifier}`,
            url: `https://archive.org/download/${doc.identifier}`,
            type: 'video',
            source: 'Internet Archive',
            meta: doc.creator || 'Video',
            downloads: doc.downloads || 0,
            tags: [],
            iaIdentifier: doc.identifier,
        }));
    } catch (e) {
        return [];
    }
}

// 2. Stock Video — Wikimedia + Internet Archive merged (24 items total)
async function searchWikimediaVideo(query, page) {
    try {
        const [wikiResults, archiveResults] = await Promise.all([
            searchWikimediaVideoDirect(query, page),
            searchArchiveVideos(query, page)
        ]);
        return [...wikiResults, ...archiveResults];
    } catch (e) {
        console.error('Video combined fetch failed:', e);
        return [];
    }
}

// 3. Wikimedia Commons — PNG / Graphics (24 items)
async function searchWikimediaPNG(query, page) {
    const limit = 24;
    const offset = (page - 1) * limit;
    const searchQuery = query ? `${query} filetype:bitmap` : `transparent clipart filetype:bitmap`;
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(searchQuery)}&gsrnamespace=6&gsrlimit=${limit}&gsroffset=${offset}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=320&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Wikimedia search failed');
    const data = await res.json();
    let results = [];
    if (data.query && data.query.pages) {
        Object.values(data.query.pages).forEach(p => {
            const info = p.imageinfo?.[0];
            if (info && info.url) {
                results.push({
                    id: 'wm_p_' + p.pageid,
                    title: (p.title || '').replace('File:', '').replace(/\.[^.]+$/, ''),
                    thumb: info.thumburl || info.url,
                    url: info.url,
                    type: 'png',
                    source: 'Wikimedia',
                    meta: `${info.width || '?'}×${info.height || '?'}`,
                    tags: [],
                });
            }
        });
    }
    return results;
}

// 4. Internet Archive — Audio (Music & SFX) (24 items)
async function searchInternetArchiveAudio(query, page, subtype) {
    const rows = 24;
    const pageNum = page;
    let q;
    if (subtype === 'sfx') {
        q = query 
            ? `(${query}) AND mediatype:audio AND (subject:"sound effects" OR subject:sfx OR title:"sound effect")`
            : `mediatype:audio AND (subject:"sound effects" OR subject:sfx OR title:"sound effect")`;
    } else {
        q = query 
            ? `(${query}) AND mediatype:audio AND (subject:music OR subject:song OR subject:soundtrack)`
            : `mediatype:audio AND (collection:netlabels OR collection:free-music-archive OR subject:"synthwave" OR subject:"lofi" OR subject:"soundtrack" OR subject:"game soundtrack")`;
    }

    const sortField = state.sort === 'popular' || !query ? 'downloads+desc' : (state.sort === 'newest' ? 'date+desc' : '');
    let url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=description&fl[]=downloads&fl[]=creator&output=json&rows=${rows}&page=${pageNum}`;
    if (sortField) url += `&sort[]=${sortField}`;

    const res = await fetch(url);
    if (!res.ok) throw new Error('Internet Archive search failed');
    const data = await res.json();

    return (data.response?.docs || []).map(doc => ({
        id: 'ia_a_' + doc.identifier,
        title: doc.title || doc.identifier,
        thumb: `https://archive.org/services/img/${doc.identifier}`,
        url: `https://archive.org/download/${doc.identifier}`,
        detailUrl: `https://archive.org/details/${doc.identifier}`,
        type: subtype === 'sfx' ? 'sfx' : 'music',
        source: 'Internet Archive',
        meta: doc.creator || '',
        downloads: doc.downloads || 0,
        tags: [],
        iaIdentifier: doc.identifier,
    }));
}

// 5. Internet Archive — Movies & Series (24 items)
async function searchInternetArchiveMovies(query, page) {
    const rows = 24;
    const q = query ? `(${query}) AND mediatype:movies` : `mediatype:movies AND (collection:classic_cartoons OR collection:feature_films OR subject:"classic cartoons" OR subject:"feature films")`;
    const sortField = state.sort === 'popular' || !query ? 'downloads+desc' : (state.sort === 'newest' ? 'date+desc' : '');
    let url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=description&fl[]=downloads&fl[]=creator&fl[]=year&fl[]=language&output=json&rows=${rows}&page=${page}`;
    if (sortField) url += `&sort[]=${sortField}`;

    const res = await fetch(url);
    if (!res.ok) throw new Error('Internet Archive search failed');
    const data = await res.json();

    return (data.response?.docs || []).map(doc => ({
        id: 'ia_m_' + doc.identifier,
        title: doc.title || doc.identifier,
        thumb: `https://archive.org/services/img/${doc.identifier}`,
        url: `https://archive.org/download/${doc.identifier}`,
        detailUrl: `https://archive.org/details/${doc.identifier}`,
        type: 'movie',
        source: 'Internet Archive',
        meta: [doc.year, doc.language, doc.creator].filter(Boolean).join(' · '),
        downloads: doc.downloads || 0,
        tags: [],
        iaIdentifier: doc.identifier,
    }));
}

// Helper: nekos.best Anime images
async function fetchNekosBest(query) {
    const url = `https://nekos.best/api/v2/neko?amount=12`;
    try {
        const res = await fetch(url);
        if (!res.ok) return [];
        const data = await res.json();
        return (data.results || []).map((item, idx) => ({
            id: 'nb_' + Date.now() + '_' + idx,
            title: item.artist_name ? `Art by ${item.artist_name}` : 'Anime Illustration',
            thumb: item.url,
            url: item.url,
            type: 'anime',
            source: 'nekos.best',
            meta: 'SFW Art',
            tags: [item.character_name].filter(Boolean),
        }));
    } catch (e) {
        return [];
    }
}

// 6. Safebooru + nekos.best merged (24 items total)
async function searchSafebooru(query, page) {
    const limit = 12;
    const pid = page - 1;
    let url;
    if (query) {
        const tags = query.replace(/\s+/g, '_');
        url = `https://safebooru.org/index.php?page=dapi&s=post&q=index&tags=${encodeURIComponent(tags)}&json=1&limit=${limit}&pid=${pid}`;
    } else {
        url = `https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=${limit}&pid=${pid}`;
    }
    
    try {
        const [safebooruRes, nekosRes] = await Promise.all([
            fetch(url).then(r => r.ok ? r.json() : []),
            query ? [] : fetchNekosBest(query) // Only load nekos.best for default popular anime feed
        ]);
        
        const safebooruData = Array.isArray(safebooruRes) ? safebooruRes : [];
        const safebooruResults = safebooruData.map(item => ({
            id: 'sb_' + item.id,
            title: (item.tags || '').split(' ').slice(0, 4).join(', ') || 'Anime Art',
            thumb: item.sample_url || item.file_url,
            url: item.file_url,
            type: 'anime',
            source: 'Safebooru',
            meta: `${item.width}×${item.height}`,
            tags: (item.tags || '').split(' ').slice(0, 8),
        }));
        
        return [...safebooruResults, ...nekosRes];
    } catch (e) {
        console.error('Anime search failed:', e);
        return [];
    }
}

// 7. VFX — Dedicated editor category (24 items: 12 Unsplash photos, 12 Internet Archive videos)
async function searchVFX(query, page) {
    const vfxUnsplashQuery = query ? `${query} overlay` : "smoke fire sparks light overlay";
    const unsplashUrl = `https://unsplash.com/napi/search/photos?query=${encodeURIComponent(vfxUnsplashQuery)}&per_page=12&page=${page}`;
    
    const iaQuery = query
        ? `(${query}) AND mediatype:movies AND format:(mp4 OR webm) AND (subject:vfx OR subject:"green screen" OR subject:overlay OR subject:transition OR subject:chroma OR subject:effects OR "green screen" OR vfx)`
        : `mediatype:movies AND format:(mp4 OR webm) AND (subject:"green screen" OR subject:vfx OR subject:"chroma key" OR subject:"muzzle flash" OR subject:"transition overlay")`;
        
    const iaUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(iaQuery)}&fl[]=identifier&fl[]=title&fl[]=description&fl[]=downloads&fl[]=creator&output=json&rows=12&page=${page}&sort[]=downloads+desc`;

    try {
        const [unsplashRes, iaRes] = await Promise.all([
            fetch(unsplashUrl).then(r => r.ok ? r.json() : null).catch(() => null),
            fetch(iaUrl).then(r => r.ok ? r.json() : null).catch(() => null)
        ]);

        let unsplashResults = [];
        if (unsplashRes && unsplashRes.results) {
            unsplashResults = unsplashRes.results.map(item => ({
                id: 'vfx_un_' + item.id,
                title: item.alt_description || item.description || 'VFX Overlay',
                thumb: item.urls.small,
                url: item.urls.full,
                type: 'photo',
                source: 'Unsplash',
                meta: `${item.width}×${item.height}`,
                tags: (item.tags || []).map(t => t.title).slice(0, 5),
                author: item.user?.name || '',
            }));
        }

        let iaResults = [];
        if (iaRes && iaRes.response && iaRes.response.docs) {
            iaResults = (iaRes.response.docs || []).map(doc => ({
                id: 'vfx_ia_' + doc.identifier,
                title: doc.title || doc.identifier,
                thumb: `https://archive.org/services/img/${doc.identifier}`,
                url: `https://archive.org/download/${doc.identifier}`,
                type: 'video',
                source: 'Internet Archive',
                meta: doc.creator || 'VFX Video',
                downloads: doc.downloads || 0,
                tags: [],
                iaIdentifier: doc.identifier,
            }));
        }

        return [...unsplashResults, ...iaResults];
    } catch (e) {
        console.error('VFX search failed:', e);
        return [];
    }
}

// =============================================
// RENDER RESULTS
// =============================================
function showSkeletons() {
    let html = '';
    for (let i = 0; i < 12; i++) {
        html += `<div class="skeleton-card"><div class="skeleton-thumb"></div><div class="skeleton-info"><div class="skeleton-line"></div><div class="skeleton-line short"></div></div></div>`;
    }
    els.resultsGrid.innerHTML = html;
}

function renderResults(results, append) {
    if (!append) {
        els.resultsGrid.innerHTML = '';
        els.resultsGrid.scrollTop = 0;
    }

    if (!append && results.length === 0) {
        els.resultsGrid.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1">
                <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" fill="none" width="48" height="48"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <h3>No results found</h3>
                <p>Try different keywords or switch to another category.</p>
            </div>`;
        return;
    }

    results.forEach((item, i) => {
        const card = createAssetCard(item, append ? els.resultsGrid.children.length + i : i);
        els.resultsGrid.appendChild(card);
    });
}

async function handleVideoHover(videoEl) {
    if (videoEl.src) {
        videoEl.play().catch(() => {});
        return;
    }

    const card = videoEl.closest('.asset-card');
    if (!card) return;

    const item = card._item;
    if (!item || !item.iaIdentifier) return;

    card.classList.add('resolving-video');

    try {
        const resolvedUrl = await resolveInternetArchiveMedia(item.iaIdentifier, ['mp4', 'webm']);
        if (resolvedUrl) {
            item.url = resolvedUrl;
            videoEl.src = resolvedUrl;
            if (videoEl.matches(':hover')) {
                videoEl.play().catch(() => {});
            }
        } else {
            handleVideoError(videoEl);
        }
    } catch (e) {
        console.error('Hover resolve error:', e);
        handleVideoError(videoEl);
    } finally {
        card.classList.remove('resolving-video');
    }
}

function handleVideoLeave(videoEl) {
    videoEl.pause();
    if (videoEl.src) {
        videoEl.currentTime = 0;
    }
    const card = videoEl.closest('.asset-card');
    if (card) {
        card.classList.remove('resolving-video');
    }
}

function handleVideoError(videoEl) {
    videoEl.removeAttribute('poster');
    videoEl.style.display = 'none';
    const fallbackIcon = videoEl.nextElementSibling;
    if (fallbackIcon) {
        fallbackIcon.style.display = 'flex';
    }
}

function createAssetCard(item, index) {
    const card = document.createElement('div');
    card.className = 'asset-card';
    card.dataset.id = item.id;
    card.style.animationDelay = `${Math.min(index * 0.02, 0.3)}s`;
    card._item = item;

    const isFav = state.favorites.some(f => f.id === item.id);

    // Determine media HTML
    let mediaHtml = '';
    if (item.type === 'music' || item.type === 'sfx') {
        mediaHtml = `
            <div class="asset-sound-icon">
                <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" fill="none">
                    ${item.type === 'music'
                        ? '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'
                        : '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>'}
                </svg>
                <div class="sound-bars">
                    <div class="sound-bar"></div><div class="sound-bar"></div><div class="sound-bar"></div>
                    <div class="sound-bar"></div><div class="sound-bar"></div><div class="sound-bar"></div><div class="sound-bar"></div>
                </div>
            </div>`;
    } else if (item.type === 'movie') {
        mediaHtml = `
            <img class="asset-thumb" src="${escapeHtml(item.thumb)}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
            <div class="asset-movie-icon" style="display:none">
                <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" fill="none">
                    <rect x="2" y="2" width="20" height="20" rx="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/><line x1="17" y1="17" x2="22" y2="17"/>
                </svg>
            </div>`;
    } else if (item.type === 'video') {
        const isIAVideo = !!item.iaIdentifier;
        const videoSrc = isIAVideo ? '' : item.url;
        mediaHtml = `
            <video class="asset-thumb" poster="${escapeHtml(item.thumb)}" ${videoSrc ? `src="${escapeHtml(videoSrc)}"` : ''} muted loop preload="none" onmouseenter="handleVideoHover(this)" onmouseleave="handleVideoLeave(this)" onerror="handleVideoError(this)"></video>
            <div class="asset-movie-icon" style="display:none; height:110px;">
                <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" fill="none">
                    <rect x="2" y="2" width="20" height="20" rx="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/>
                </svg>
            </div>`;
    } else {
        mediaHtml = `<img class="asset-thumb" src="${escapeHtml(item.thumb)}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2280%22 height=%2280%22%3E%3Crect fill=%22%23222240%22 width=%2280%22 height=%2280%22/%3E%3C/svg%3E'">`;
    }

    // Badge class
    const badgeClass = {
        photo: 'badge-photo', video: 'badge-video', music: 'badge-music',
        sfx: 'badge-sfx', anime: 'badge-anime', png: 'badge-png', movie: 'badge-movie',
    }[item.type] || '';

    const badgeLabel = {
        photo: 'PHOTO', video: 'VIDEO', music: 'MUSIC',
        sfx: 'SFX', anime: 'ANIME', png: 'PNG', movie: 'MOVIE',
    }[item.type] || item.type.toUpperCase();

    // Show "remove BG" button only for image types
    const showBgBtn = ['photo', 'anime', 'png'].includes(item.type);

    card.innerHTML = `
        ${mediaHtml}
        <span class="asset-badge ${badgeClass}">${badgeLabel}</span>
        <div class="asset-info">
            <div class="asset-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
            <div class="asset-meta">${escapeHtml(item.source || '')}${item.meta ? ' · ' + escapeHtml(item.meta) : ''}${item.downloads ? ' · ↓' + formatNumber(item.downloads) : ''}</div>
        </div>
        <div class="card-overlay">
            <button class="overlay-btn btn-download" title="Download & Import">
                <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            </button>
            <button class="overlay-btn btn-fav ${isFav ? 'is-fav' : ''}" title="${isFav ? 'Remove from Favorites' : 'Add to Favorites'}">
                <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="${isFav ? 'currentColor' : 'none'}" stroke-linecap="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
            </button>
            ${showBgBtn ? `
            <button class="overlay-btn btn-remove-bg" title="Remove Background">
                <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><circle cx="6" cy="6" r="3"/><path d="M8.12 8.12L21 21"/><path d="M3 21l5.05-5.05"/></svg>
            </button>` : ''}
        </div>`;

    // Event: Click card → preview
    card.addEventListener('click', (e) => {
        if (e.target.closest('.overlay-btn')) return;
        openPreview(item);
    });

    // Event: Download button
    card.querySelector('.btn-download').addEventListener('click', (e) => {
        e.stopPropagation();
        downloadAndImport(item);
    });

    // Event: Favorite button
    card.querySelector('.btn-fav').addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavorite(item, card.querySelector('.btn-fav'));
    });

    // Event: Remove BG button
    const bgBtn = card.querySelector('.btn-remove-bg');
    if (bgBtn) {
        bgBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            switchView('bgremover');
            loadImageForBGRemoval(item.thumb || item.url);
        });
    }

    return card;
}

// =============================================
// PREVIEW MODAL
// =============================================
function openPreview(item) {
    state.previewItem = item;

    els.modalTitle.textContent = item.title;

    // Media
    els.modalImage.style.display = 'none';
    els.modalVideo.style.display = 'none';
    els.modalAudio.style.display = 'none';

    if (item.type === 'video' || item.type === 'movie') {
        els.modalVideo.style.display = 'block';
        els.modalVideo.src = '';
        if (item.type === 'movie') {
            // For IA movies, show thumbnail as image instead
            els.modalImage.style.display = 'block';
            els.modalImage.src = item.thumb;
            els.modalVideo.style.display = 'none';
        } else {
            // It's a video
            if (item.iaIdentifier && item.url.includes('/download/')) {
                // Not resolved yet! Resolve on the fly
                els.modalTitle.textContent = `Resolving video... ${item.title}`;
                resolveInternetArchiveMedia(item.iaIdentifier, ['mp4', 'webm'])
                    .then(resolvedUrl => {
                        if (resolvedUrl) {
                            item.url = resolvedUrl;
                            els.modalVideo.src = resolvedUrl;
                            els.modalVideo.play().catch(e => console.error(e));
                        } else {
                            els.modalVideo.style.display = 'none';
                            els.modalImage.style.display = 'block';
                            els.modalImage.src = item.thumb;
                        }
                        els.modalTitle.textContent = item.title;
                    })
                    .catch(e => {
                        console.warn(e);
                        els.modalTitle.textContent = item.title;
                    });
            } else {
                els.modalVideo.src = item.url;
                els.modalVideo.play().catch(() => {});
            }
        }
    } else if (item.type === 'music' || item.type === 'sfx') {
        els.modalAudio.style.display = 'block';
        
        // Reset player
        els.audioPlayer.pause();
        els.audioPlayer.src = '';
        
        const soundBars = els.modalAudio.querySelector('.sound-bars');
        if (soundBars) soundBars.style.opacity = '0.3';
        
        let audioUrl = item.url;
        if (item.iaIdentifier) {
            // IA URLs require direct audio file resolution
            els.modalTitle.textContent = `Resolving audio... ${item.title}`;
            fetch(`https://archive.org/metadata/${item.iaIdentifier}/files`)
                .then(r => r.json())
                .then(metaData => {
                    if (metaData.result && metaData.result.length > 0) {
                        const playable = metaData.result.find(f =>
                            /\.(mp3|wav|ogg|flac)$/i.test(f.name)
                        );
                        if (playable) {
                            audioUrl = `https://archive.org/download/${item.iaIdentifier}/${encodeURIComponent(playable.name)}`;
                            els.audioPlayer.src = audioUrl;
                            els.audioPlayer.play().catch(e => console.error(e));
                        }
                    }
                    els.modalTitle.textContent = item.title;
                })
                .catch(e => {
                    console.warn(e);
                    els.modalTitle.textContent = item.title;
                });
        } else {
            els.audioPlayer.src = audioUrl;
            els.audioPlayer.play().catch(e => console.error(e));
        }

        els.audioPlayer.onplay = () => {
            if (soundBars) soundBars.style.opacity = '1';
        };
        els.audioPlayer.onpause = () => {
            if (soundBars) soundBars.style.opacity = '0.3';
        };
    } else {
        els.modalImage.style.display = 'block';
        els.modalImage.src = item.url || item.thumb;
    }

    // Details
    let details = '';
    if (item.source) details += `<span class="modal-detail"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>${escapeHtml(item.source)}</span>`;
    if (item.meta) details += `<span class="modal-detail"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>${escapeHtml(item.meta)}</span>`;
    if (item.author) details += `<span class="modal-detail"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>${escapeHtml(item.author)}</span>`;
    if (item.downloads) details += `<span class="modal-detail"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>${formatNumber(item.downloads)} downloads</span>`;
    els.modalDetails.innerHTML = details;

    // Tags
    els.modalTags.innerHTML = (item.tags || []).map(t => `<span class="modal-tag">${escapeHtml(t)}</span>`).join('');

    // Show/hide BG remove button
    els.modalRemoveBg.style.display = ['photo', 'anime', 'png'].includes(item.type) ? '' : 'none';

    els.previewModal.classList.add('active');
}

function closeModal() {
    els.previewModal.classList.remove('active');
    els.modalVideo.pause();
    els.modalVideo.src = '';
    
    // Pause and reset audio player as well
    els.audioPlayer.pause();
    els.audioPlayer.src = '';
    const soundBars = els.modalAudio.querySelector('.sound-bars');
    if (soundBars) soundBars.style.opacity = '0.3';
    
    state.previewItem = null;
}

// =============================================
// DOWNLOAD MANAGER
// =============================================
function downloadAndImport(item) {
    const downloadId = Date.now() + '_' + Math.random().toString(36).substr(2, 5);

    const dl = {
        id: downloadId,
        item: item,
        progress: 0,
        status: 'queued',  // queued | downloading | importing | done | error
    };

    state.downloads.unshift(dl);
    updateDownloadUI();
    showToast(`Downloading: ${item.title}`, 'info');

    // Process download
    processDownload(dl);
}

async function processDownload(dl) {
    if (state.activeDownloads >= state.maxParallel) {
        // Wait for a slot
        const waitForSlot = () => new Promise(resolve => {
            const check = setInterval(() => {
                if (state.activeDownloads < state.maxParallel) {
                    clearInterval(check);
                    resolve();
                }
            }, 500);
        });
        await waitForSlot();
    }

    state.activeDownloads++;
    dl.status = 'downloading';
    updateDownloadUI();

    try {
        let downloadUrl = dl.item.url;

        // For Internet Archive items, we need to find the actual file
        if (dl.item.iaIdentifier) {
            try {
                const metaRes = await fetch(`https://archive.org/metadata/${dl.item.iaIdentifier}/files`);
                const metaData = await metaRes.json();
                if (metaData.result && metaData.result.length > 0) {
                    // Find first playable file
                    const playable = metaData.result.find(f =>
                        /\.(mp3|mp4|wav|ogg|flac|avi|mkv|webm|jpg|png)$/i.test(f.name)
                    );
                    if (playable) {
                        downloadUrl = `https://archive.org/download/${dl.item.iaIdentifier}/${encodeURIComponent(playable.name)}`;
                    }
                }
            } catch (e) {
                console.warn('Could not fetch IA metadata, using direct URL');
            }
        }

        const ext = getExtension(downloadUrl, dl.item.type);
        const safeTitle = dl.item.title.replace(/[^a-z0-9]/gi, '_').substring(0, 50);

        let filePath;
        if (fs && os && path) {
            const tmpDir = path.join(os.tmpdir(), 'OpenAssets');
            if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
            filePath = path.join(tmpDir, `OA_${Date.now()}_${safeTitle}.${ext}`);
        } else {
            // Browser mode: trigger direct download
            triggerBrowserDownload(downloadUrl, `${safeTitle}.${ext}`);
            dl.status = 'done';
            dl.progress = 100;
            state.activeDownloads--;
            updateDownloadUI();
            showToast(`Downloaded: ${dl.item.title}`, 'success');
            return;
        }

        // Node.js download with progress
        await downloadFileWithProgress(downloadUrl, filePath, (progress) => {
            dl.progress = progress;
            updateDownloadUI();
        });

        // Import to AE
        dl.status = 'importing';
        updateDownloadUI();

        if (csInterface) {
            const typeMap = { photo: 'image', video: 'video', anime: 'image', png: 'image', music: 'audio', sfx: 'audio', movie: 'video' };
            const importType = typeMap[dl.item.type] || 'image';
            const escapedPath = filePath.replace(/\\/g, '\\\\');
            const script = `importAsset("${escapedPath}", "${importType}")`;

            csInterface.evalScript(script, (res) => {
                if (res === 'Success') {
                    dl.status = 'done';
                    showToast(`Imported: ${dl.item.title}`, 'success');
                } else {
                    dl.status = 'done'; // Still downloaded, just import failed
                    showToast(`Downloaded but import failed: ${res}`, 'warning');
                }
                dl.progress = 100;
                state.activeDownloads--;
                updateDownloadUI();
            });
        } else {
            dl.status = 'done';
            dl.progress = 100;
            state.activeDownloads--;
            updateDownloadUI();
            showToast(`Downloaded: ${dl.item.title}`, 'success');
        }

    } catch (err) {
        console.error('Download error:', err);
        dl.status = 'error';
        state.activeDownloads--;
        updateDownloadUI();
        showToast(`Download failed: ${dl.item.title}`, 'error');
    }
}

function downloadFileWithProgress(url, dest, onProgress) {
    return new Promise((resolve, reject) => {
        const protocol = url.startsWith('https') ? https : http;
        const request = protocol.get(url, { headers: { 'User-Agent': 'OpenAssets/1.0' } }, (response) => {
            // Handle redirects
            if (response.statusCode === 301 || response.statusCode === 302) {
                return downloadFileWithProgress(response.headers.location, dest, onProgress).then(resolve).catch(reject);
            }

            if (response.statusCode !== 200) {
                reject(new Error(`HTTP ${response.statusCode}`));
                return;
            }

            const totalBytes = parseInt(response.headers['content-length'] || 0, 10);
            let downloadedBytes = 0;

            const file = fs.createWriteStream(dest);

            response.on('data', (chunk) => {
                downloadedBytes += chunk.length;
                if (totalBytes > 0) {
                    onProgress(Math.round((downloadedBytes / totalBytes) * 100));
                }
            });

            response.pipe(file);
            file.on('finish', () => {
                file.close();
                onProgress(100);
                resolve();
            });
        });

        request.on('error', (err) => {
            try { fs.unlinkSync(dest); } catch (e) { /* ignore */ }
            reject(err);
        });

        request.setTimeout(30000, () => {
            request.abort();
            reject(new Error('Download timeout'));
        });
    });
}

function triggerBrowserDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

function updateDownloadUI() {
    const active = state.downloads.filter(d => d.status === 'downloading' || d.status === 'queued');
    const count = active.length;

    // Badge
    if (count > 0) {
        els.downloadCount.textContent = count;
        els.downloadCount.classList.remove('hidden');
    } else {
        els.downloadCount.classList.add('hidden');
    }

    // Download list
    els.downloadList.innerHTML = state.downloads.slice(0, 20).map(dl => {
        const statusClass = dl.status === 'done' ? 'status-done' : (dl.status === 'error' ? 'status-error' : 'status-active');
        const statusText = {
            queued: '⏳',
            downloading: `${dl.progress}%`,
            importing: '📦',
            done: '✅',
            error: '❌',
        }[dl.status] || '';

        const icon = {
            photo: '📷', video: '🎬', music: '🎵', sfx: '🔊', anime: '🎨', png: '🖼️', movie: '🎥',
        }[dl.item.type] || '📁';

        return `
            <div class="download-item">
                <div class="download-item-icon">${icon}</div>
                <div class="download-item-info">
                    <div class="download-item-name">${escapeHtml(dl.item.title)}</div>
                    <div class="download-progress-bar">
                        <div class="download-progress-fill ${dl.status === 'downloading' ? 'active' : ''}" style="width:${dl.progress}%"></div>
                    </div>
                </div>
                <div class="download-item-status ${statusClass}">${statusText}</div>
            </div>`;
    }).join('');
}

function toggleDownloadPanel() {
    els.downloadPanel.classList.toggle('active');
}

// =============================================
// FAVORITES
// =============================================
function toggleFavorite(item, btnEl) {
    const idx = state.favorites.findIndex(f => f.id === item.id);
    if (idx >= 0) {
        state.favorites.splice(idx, 1);
        if (btnEl) {
            btnEl.classList.remove('is-fav');
            btnEl.querySelector('svg').setAttribute('fill', 'none');
        }
        showToast('Removed from favorites', 'info');
    } else {
        state.favorites.push(item);
        if (btnEl) {
            btnEl.classList.add('is-fav');
            btnEl.querySelector('svg').setAttribute('fill', 'currentColor');
        }
        showToast('Added to favorites ❤️', 'success');
    }
    saveFavorites();
    updateFavCount();
}

function saveFavorites() {
    localStorage.setItem('oa_favorites', JSON.stringify(state.favorites));
}

function updateFavCount() {
    const count = state.favorites.length;
    if (count > 0) {
        els.favCount.textContent = count;
        els.favCount.classList.remove('hidden');
    } else {
        els.favCount.classList.add('hidden');
    }
}

function renderFavorites() {
    if (state.favorites.length === 0) {
        els.favoritesGrid.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1">
                <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" fill="none" width="48" height="48"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                <h3>No favorites yet</h3>
                <p>Click the ❤️ button on any asset to save it here.</p>
            </div>`;
        return;
    }

    els.favoritesGrid.innerHTML = '';
    state.favorites.forEach((item, i) => {
        els.favoritesGrid.appendChild(createAssetCard(item, i));
    });
}

// =============================================
// BG REMOVER
// =============================================
let bgRemovalModel = null;
let bgResultBlob = null;

async function handleBGRemoverFile(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        loadImageForBGRemoval(e.target.result);
    };
    reader.readAsDataURL(file);
}

async function getLocalImageDataUrl(url) {
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        return url; // Already a local path or data URL
    }
    
    // If Node.js is available (CEP environment), fetch the image via Node.js to bypass CORS restrictions
    if (fs && https && http) {
        return new Promise((resolve, reject) => {
            const protocol = url.startsWith('https') ? https : http;
            const request = protocol.get(url, { headers: { 'User-Agent': 'OpenAssets/1.0' } }, (response) => {
                if (response.statusCode === 301 || response.statusCode === 302) {
                    return getLocalImageDataUrl(response.headers.location).then(resolve).catch(reject);
                }
                if (response.statusCode !== 200) {
                    reject(new Error(`HTTP ${response.statusCode}`));
                    return;
                }
                const chunks = [];
                response.on('data', (chunk) => chunks.push(chunk));
                response.on('end', () => {
                    const buffer = Buffer.concat(chunks);
                    const mime = response.headers['content-type'] || 'image/png';
                    resolve(`data:${mime};base64,${buffer.toString('base64')}`);
                });
            });
            request.on('error', (err) => reject(err));
            request.setTimeout(15000, () => {
                request.abort();
                reject(new Error('Image fetch timeout'));
            });
        });
    } else {
        // Fallback for standalone browser testing
        const res = await fetch(url);
        const blob = await res.blob();
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.readAsDataURL(blob);
        });
    }
}

async function loadImageForBGRemoval(imageSrc) {
    // Show processing
    els.bgrDropzone.style.display = 'none';
    els.bgrProcessing.classList.add('active');
    els.bgrPreview.classList.remove('active');
    els.bgrOriginal.src = '';
    els.bgrResult.src = '';

    try {
        els.bgrStatus.textContent = 'Downloading image...';
        const localDataUrl = await getLocalImageDataUrl(imageSrc);
        
        els.bgrOriginal.src = localDataUrl;
        els.bgrStatus.textContent = 'Removing background...';

        const result = await removeBackgroundCanvas(localDataUrl);
        bgResultBlob = result;

        els.bgrResult.src = URL.createObjectURL(result);
        els.bgrProcessing.classList.remove('active');
        els.bgrPreview.classList.add('active');
        showToast('Background removed! ✂️', 'success');

    } catch (err) {
        console.error('BG removal error:', err);
        els.bgrStatus.textContent = 'Error: ' + err.message;
        showToast('Background removal failed: ' + err.message, 'error');
    }
}

function removeBackgroundCanvas(imageSrc) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'Anonymous';
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0);

                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const data = imageData.data;

                // Sample corners to detect background color
                const corners = [
                    getPixel(data, canvas.width, 0, 0),
                    getPixel(data, canvas.width, canvas.width - 1, 0),
                    getPixel(data, canvas.width, 0, canvas.height - 1),
                    getPixel(data, canvas.width, canvas.width - 1, canvas.height - 1),
                ];

                // Average background color
                const bgColor = {
                    r: Math.round(corners.reduce((s, c) => s + c.r, 0) / 4),
                    g: Math.round(corners.reduce((s, c) => s + c.g, 0) / 4),
                    b: Math.round(corners.reduce((s, c) => s + c.b, 0) / 4),
                };

                // Threshold for color distance
                const threshold = 60;

                // Flood fill from edges
                const visited = new Uint8Array(canvas.width * canvas.height);
                const queue = [];

                // Add all edge pixels to queue
                for (let x = 0; x < canvas.width; x++) {
                    queue.push([x, 0]);
                    queue.push([x, canvas.height - 1]);
                }
                for (let y = 0; y < canvas.height; y++) {
                    queue.push([0, y]);
                    queue.push([canvas.width - 1, y]);
                }

                while (queue.length > 0) {
                    const [x, y] = queue.pop();
                    const idx = y * canvas.width + x;

                    if (x < 0 || x >= canvas.width || y < 0 || y >= canvas.height) continue;
                    if (visited[idx]) continue;
                    visited[idx] = 1;

                    const px = getPixel(data, canvas.width, x, y);
                    const dist = colorDistance(px, bgColor);

                    if (dist < threshold) {
                        // Make transparent
                        const pixIdx = idx * 4;
                        data[pixIdx + 3] = 0; // Alpha = 0

                        // Add neighbors
                        queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
                    }
                }

                // Smooth edges with anti-aliasing pass
                smoothEdges(data, canvas.width, canvas.height);

                ctx.putImageData(imageData, 0, 0);

                canvas.toBlob((blob) => {
                    resolve(blob);
                }, 'image/png');

            } catch (err) {
                reject(err);
            }
        };
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = imageSrc;
    });
}

function getPixel(data, width, x, y) {
    const i = (y * width + x) * 4;
    return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
}

function colorDistance(c1, c2) {
    return Math.sqrt((c1.r - c2.r) ** 2 + (c1.g - c2.g) ** 2 + (c1.b - c2.b) ** 2);
}

function smoothEdges(data, width, height) {
    // Simple edge smoothing - average alpha of semi-transparent boundary pixels
    const tempAlpha = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) {
        tempAlpha[i] = data[i * 4 + 3];
    }

    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const idx = y * width + x;
            const a = tempAlpha[idx];
            if (a === 0 || a === 255) continue;

            // Average with neighbors
            const neighbors = [
                tempAlpha[idx - 1], tempAlpha[idx + 1],
                tempAlpha[idx - width], tempAlpha[idx + width],
            ];
            const avg = Math.round((a + neighbors.reduce((s, n) => s + n, 0)) / 5);
            data[idx * 4 + 3] = avg;
        }
    }
}

function resetBGRemover() {
    els.bgrDropzone.style.display = '';
    els.bgrProcessing.classList.remove('active');
    els.bgrPreview.classList.remove('active');
    els.bgrFileInput.value = '';
    bgResultBlob = null;
}

async function saveBGResult() {
    if (!bgResultBlob) return;

    if (fs && os && path) {
        const tmpDir = path.join(os.tmpdir(), 'OpenAssets');
        if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
        const filePath = path.join(tmpDir, `OA_transparent_${Date.now()}.png`);

        const buffer = Buffer.from(await bgResultBlob.arrayBuffer());
        fs.writeFileSync(filePath, buffer);
        showToast(`Saved: ${filePath}`, 'success');
    } else {
        // Browser mode
        const url = URL.createObjectURL(bgResultBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `transparent_${Date.now()}.png`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('PNG saved!', 'success');
    }
}

async function importBGResult() {
    if (!bgResultBlob || !csInterface || !fs || !os || !path) {
        showToast('Import only works inside Adobe', 'warning');
        return;
    }

    const tmpDir = path.join(os.tmpdir(), 'OpenAssets');
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
    const filePath = path.join(tmpDir, `OA_transparent_${Date.now()}.png`);

    const buffer = Buffer.from(await bgResultBlob.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    const escapedPath = filePath.replace(/\\/g, '\\\\');
    csInterface.evalScript(`importAsset("${escapedPath}", "image")`, (res) => {
        if (res === 'Success') {
            showToast('Imported transparent PNG to AE! ✂️', 'success');
        } else {
            showToast('Import failed: ' + res, 'error');
        }
    });
}

// =============================================
// TOAST NOTIFICATIONS
// =============================================
function showToast(message, type = 'info') {
    const iconMap = {
        success: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
        error: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
        warning: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
        info: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    };

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <span class="toast-icon">${iconMap[type] || iconMap.info}</span>
        <span class="toast-message">${escapeHtml(message)}</span>`;

    els.toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('toast-out');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// =============================================
// UTILITIES
// =============================================
function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatNumber(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return String(num);
}

function getExtension(url, type) {
    const match = url.match(/\.([a-zA-Z0-9]+)(?:[?#]|$)/);
    if (match) return match[1].toLowerCase().substring(0, 5);
    switch (type) {
        case 'photo': case 'anime': case 'png': return 'png';
        case 'video': case 'movie': return 'mp4';
        case 'music': case 'sfx': return 'mp3';
        default: return 'jpg';
    }
}

// =============================================
// STARTUP
// =============================================
document.addEventListener('DOMContentLoaded', init);
