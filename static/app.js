/**
 * BigQuery Release Notes Explorer - Application Logic
 */

// Application State
let allNotes = [];
let filteredNotes = [];
let currentTweetNote = null;

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const spinnerIcon = refreshBtn.querySelector('.spinner-icon');
const btnText = refreshBtn.querySelector('.btn-text');
const searchInput = document.getElementById('search-input');
const typeFilter = document.getElementById('type-filter');
const sortSelect = document.getElementById('sort-select');
const notesContainer = document.getElementById('notes-container');
const loadingSkeleton = document.getElementById('loading-skeleton');
const noResults = document.getElementById('no-results');
const alertBanner = document.getElementById('alert-banner');
const alertMessage = alertBanner.querySelector('.alert-message');

// Stats Elements
const statTotal = document.getElementById('stat-total');
const statFeatures = document.getElementById('stat-features');
const statIssues = document.getElementById('stat-issues');
const statOthers = document.getElementById('stat-others');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const modalClose = document.getElementById('modal-close');
const btnCancelTweet = document.getElementById('btn-cancel-tweet');
const btnSubmitTweet = document.getElementById('btn-submit-tweet');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const tweetPreviewLink = document.getElementById('tweet-preview-link');

// X/Twitter link calculation constant
const X_URL_LENGTH = 23;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes(false);
    setupEventListeners();
});

// Event Listeners
function setupEventListeners() {
    refreshBtn.addEventListener('click', () => fetchReleaseNotes(true));
    searchInput.addEventListener('input', filterAndRender);
    typeFilter.addEventListener('change', filterAndRender);
    sortSelect.addEventListener('change', filterAndRender);
    
    // Modal events
    modalClose.addEventListener('click', closeTweetModal);
    btnCancelTweet.addEventListener('click', closeTweetModal);
    btnSubmitTweet.addEventListener('click', postTweet);
    tweetTextarea.addEventListener('input', updateCharCount);
    
    // Close modal on click outside card
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetModal();
        }
    });

    // Close modal on escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !tweetModal.classList.contains('hidden')) {
            closeTweetModal();
        }
    });
}

// Fetch notes from server API
async function fetchReleaseNotes(forceRefresh = false) {
    showLoading(true);
    alertBanner.classList.add('hidden');
    
    try {
        const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.status === 'error') {
            throw new Error(data.error || 'Failed to fetch release notes.');
        }
        
        if (data.status === 'stale_success') {
            showAlert(data.error);
        }
        
        allNotes = data.notes || [];
        updateStats(allNotes);
        filterAndRender();
        
    } catch (error) {
        console.error('Error fetching release notes:', error);
        showAlert(`Error: ${error.message}. Please try refreshing.`);
        notesContainer.innerHTML = '';
        noResults.classList.remove('hidden');
    } finally {
        showLoading(false);
    }
}

// Show/Hide Loading states
function showLoading(isLoading) {
    if (isLoading) {
        loadingSkeleton.classList.remove('hidden');
        notesContainer.classList.add('hidden');
        noResults.classList.add('hidden');
        spinnerIcon.classList.add('spinning');
        refreshBtn.disabled = true;
        btnText.textContent = 'Refreshing...';
    } else {
        loadingSkeleton.classList.add('hidden');
        notesContainer.classList.remove('hidden');
        spinnerIcon.classList.remove('spinning');
        refreshBtn.disabled = false;
        btnText.textContent = 'Refresh Feed';
    }
}

// Show Alert Banner
function showAlert(message) {
    alertMessage.textContent = message;
    alertBanner.classList.remove('hidden');
}

// Update Dashboard Statistics
function updateStats(notes) {
    const total = notes.length;
    let features = 0;
    let issues = 0;
    let others = 0;
    
    notes.forEach(note => {
        const type = note.type.toLowerCase();
        if (type.includes('feature')) {
            features++;
        } else if (type.includes('issue') || type.includes('bug') || type.includes('fix')) {
            issues++;
        } else {
            others++;
        }
    });
    
    animateNumber('stat-total', total);
    animateNumber('stat-features', features);
    animateNumber('stat-issues', issues);
    animateNumber('stat-others', others);
}

// Helper to animate numbers
function animateNumber(elementId, targetVal) {
    const el = document.getElementById(elementId);
    if (!el) return;
    
    const startVal = parseInt(el.textContent) || 0;
    if (startVal === targetVal) {
        el.textContent = targetVal;
        return;
    }
    
    const duration = 800; // ms
    const startTime = performance.now();
    
    function update(now) {
        const progress = Math.min((now - startTime) / duration, 1);
        // Ease out quad formula
        const easeProgress = progress * (2 - progress);
        const currentVal = Math.round(startVal + easeProgress * (targetVal - startVal));
        el.textContent = currentVal;
        
        if (progress < 1) {
            requestAnimationFrame(update);
        } else {
            el.textContent = targetVal;
        }
    }
    
    requestAnimationFrame(update);
}

// Filter, Sort, and Render Release Notes
function filterAndRender() {
    const searchTerm = searchInput.value.toLowerCase().trim();
    const selectedType = typeFilter.value;
    const sortOrder = sortSelect.value;
    
    filteredNotes = allNotes.filter(note => {
        // Keyword Search Filter
        const matchesSearch = searchTerm === '' || 
            note.text.toLowerCase().includes(searchTerm) || 
            note.type.toLowerCase().includes(searchTerm) ||
            note.date.toLowerCase().includes(searchTerm);
            
        // Type Category Filter
        let matchesType = false;
        const type = note.type.toLowerCase();
        
        if (selectedType === 'all') {
            matchesType = true;
        } else if (selectedType === 'feature') {
            matchesType = type.includes('feature');
        } else if (selectedType === 'issue') {
            matchesType = type.includes('issue') || type.includes('fix') || type.includes('bug');
        } else if (selectedType === 'deprecation') {
            matchesType = type.includes('deprecation') || type.includes('deprecated');
        } else if (selectedType === 'other') {
            matchesType = !type.includes('feature') && 
                          !type.includes('issue') && 
                          !type.includes('fix') && 
                          !type.includes('bug') && 
                          !type.includes('deprecation') && 
                          !type.includes('deprecated');
        }
        
        return matchesSearch && matchesType;
    });
    
    // Sort
    filteredNotes.sort((a, b) => {
        const dateA = new Date(a.date);
        const dateB = new Date(b.date);
        return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
    });
    
    renderNotes();
}

// Render filtered notes list to DOM
function renderNotes() {
    notesContainer.innerHTML = '';
    
    if (filteredNotes.length === 0) {
        noResults.classList.remove('hidden');
        return;
    }
    
    noResults.classList.add('hidden');
    
    filteredNotes.forEach((note, index) => {
        const card = createCardElement(note, index);
        notesContainer.appendChild(card);
    });
}

// Create individual card elements
function createCardElement(note, index) {
    const card = document.createElement('article');
    
    // Categorize for CSS borders
    const type = note.type.toLowerCase();
    let typeClass = 'type-other';
    let tagClass = 'tag-other';
    
    if (type.includes('feature')) {
        typeClass = 'type-feature';
        tagClass = 'tag-feature';
    } else if (type.includes('issue') || type.includes('fix') || type.includes('bug')) {
        typeClass = 'type-issue';
        tagClass = 'tag-issue';
    } else if (type.includes('deprecation') || type.includes('deprecated')) {
        typeClass = 'type-deprecation';
        tagClass = 'tag-deprecation';
    }
    
    card.className = `release-card ${typeClass}`;
    
    // Format unique link tag based on title
    const cleanId = note.date.replace(/[^a-zA-Z0-9]/g, '_');
    card.id = `note-${cleanId}-${index}`;
    
    card.innerHTML = `
        <div class="card-header">
            <div class="tag-and-date">
                <span class="release-tag ${tagClass}">${note.type}</span>
                <span class="release-date">${note.date}</span>
            </div>
            <a href="${note.link}" target="_blank" class="btn-card-action" title="View official release documentation">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                    <polyline points="15 3 21 3 21 9"></polyline>
                    <line x1="10" y1="14" x2="21" y2="3"></line>
                </svg>
            </a>
        </div>
        <div class="card-body">
            ${note.html}
        </div>
        <div class="card-footer">
            <button class="tweet-btn" aria-label="Share update on X/Twitter">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
                <span>Share Update</span>
            </button>
            <a href="${note.link}" target="_blank" class="btn-notes-link">
                <span>Ref: ${note.date}</span>
            </a>
        </div>
    `;
    
    // Attach event to the tweet button
    const cardTweetBtn = card.querySelector('.tweet-btn');
    cardTweetBtn.addEventListener('click', () => openTweetModal(note));
    
    return card;
}

// Open Tweet Composer Modal
function openTweetModal(note) {
    currentTweetNote = note;
    
    // Compose default tweet text
    let hashtag = '#GoogleCloud';
    const type = note.type.toLowerCase();
    
    if (type.includes('feature')) {
        hashtag = '#BigQuery #CloudAI';
    } else if (type.includes('issue') || type.includes('fix') || type.includes('bug')) {
        hashtag = '#BigQuery #DevOps';
    } else if (type.includes('deprecation') || type.includes('deprecated')) {
        hashtag = '#BigQuery #CloudData';
    } else {
        hashtag = '#BigQuery';
    }
    
    const prefix = `BigQuery ${note.type} (${note.date}):\n`;
    const suffix = `\n\n${hashtag}`;
    
    // X handles secure URLs as exactly 23 characters (t.co redirection)
    const reservedChars = prefix.length + suffix.length + 1 + X_URL_LENGTH;
    const maxBodyLength = 280 - reservedChars;
    
    let body = note.text;
    if (body.length > maxBodyLength) {
        // Substring and add ellipsis
        body = body.substring(0, maxBodyLength - 3) + '...';
    }
    
    const draftText = `${prefix}${body}${suffix}`;
    
    tweetTextarea.value = draftText;
    tweetPreviewLink.textContent = note.link;
    
    updateCharCount();
    
    tweetModal.classList.remove('hidden');
    tweetModal.setAttribute('aria-hidden', 'false');
    tweetTextarea.focus();
}

// Close Tweet Composer Modal
function closeTweetModal() {
    tweetModal.classList.add('hidden');
    tweetModal.setAttribute('aria-hidden', 'true');
    currentTweetNote = null;
}

// Character Count Handler
function updateCharCount() {
    const text = tweetTextarea.value;
    
    // Base characters in textarea
    let length = text.length;
    
    // Total including the URL (which takes up 23 characters plus 1 space)
    const totalLength = length + 1 + X_URL_LENGTH;
    
    charCounter.textContent = `${totalLength} / 280`;
    
    // Color coding helper styling
    const counterWrapper = document.querySelector('.char-counter-bar');
    counterWrapper.classList.remove('limit-warning', 'limit-error');
    btnSubmitTweet.disabled = false;
    
    if (totalLength > 280) {
        counterWrapper.classList.add('limit-error');
        btnSubmitTweet.disabled = true;
    } else if (totalLength > 260) {
        counterWrapper.classList.add('limit-warning');
    }
}

// Launch Twitter/X Share Intent
function postTweet() {
    if (!currentTweetNote) return;
    
    const text = tweetTextarea.value;
    const url = currentTweetNote.link;
    
    // Combine text and URL for X Web Intent
    const fullTweet = `${text} ${url}`;
    const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(fullTweet)}`;
    
    window.open(intentUrl, '_blank', 'noopener,noreferrer');
    closeTweetModal();
}
