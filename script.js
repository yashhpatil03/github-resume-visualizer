/* ========================================
   GITHUB RESUME VISUALIZER
   Complete JavaScript with Search History & Fixed Dark Mode
   ======================================== */

// ========== DOM ELEMENT SELECTORS ==========
const usernameInput = document.getElementById('usernameInput');
const tokenInput = document.getElementById('tokenInput');
const searchBtn = document.getElementById('searchBtn');
const resultsDiv = document.getElementById('results');
const loaderDiv = document.getElementById('loader');
const rateInfoSpan = document.getElementById('rateInfo');
const darkToggle = document.getElementById('darkModeToggle');
const historySection = document.getElementById('historySection');
const historyList = document.getElementById('historyList');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

// ========== APPLICATION STATE ==========
let allRepos = [];           // All fetched repositories
let filteredRepos = [];      // Filtered/sorted repositories
let currentUsername = '';    // Currently displayed username
let currentSort = 'stars';   // Current sort method
let currentFilter = '';      // Current filter text
let languageData = [];       // Aggregated language data
let searchHistory = [];      // Array to store search history

// ========== SEARCH HISTORY MANAGEMENT ==========

/**
 * Load search history from localStorage
 */
function loadSearchHistory() {
    const saved = localStorage.getItem('github_search_history');
    if (saved) {
        searchHistory = JSON.parse(saved);
        renderSearchHistory();
    }
}

/**
 * Save search history to localStorage
 */
function saveSearchHistory() {
    localStorage.setItem('github_search_history', JSON.stringify(searchHistory));
}

/**
 * Add a username to search history (no duplicates, keep last 10)
 */
function addToSearchHistory(username) {
    // Remove if already exists
    searchHistory = searchHistory.filter(item => item !== username);
    // Add to beginning
    searchHistory.unshift(username);
    // Keep only last 10
    if (searchHistory.length > 10) searchHistory.pop();
    saveSearchHistory();
    renderSearchHistory();
}

/**
 * Render search history chips
 */
function renderSearchHistory() {
    if (searchHistory.length === 0) {
        historySection.style.display = 'none';
        return;
    }
    historySection.style.display = 'block';
    historyList.innerHTML = searchHistory.map(username => `
        <div class="history-item" data-username="${username}">
            <i class="fab fa-github"></i> ${username}
        </div>
    `).join('');
    
    // Add click events to history items
    document.querySelectorAll('.history-item').forEach(item => {
        item.addEventListener('click', () => {
            const username = item.getAttribute('data-username');
            usernameInput.value = username;
            fetchProfileAndRepos();
        });
    });
}

/**
 * Clear entire search history
 */
function clearSearchHistory() {
    searchHistory = [];
    saveSearchHistory();
    renderSearchHistory();
}

// ========== DARK MODE MANAGEMENT ==========

/**
 * Initialize dark mode from localStorage
 */
function initDarkMode() {
    if (localStorage.getItem('darkMode') === 'enabled') {
        document.body.classList.add('dark');
    }
}

/**
 * Toggle dark mode and save preference
 */
function toggleDarkMode() {
    document.body.classList.toggle('dark');
    if (document.body.classList.contains('dark')) {
        localStorage.setItem('darkMode', 'enabled');
    } else {
        localStorage.setItem('darkMode', 'disabled');
    }
}

// ========== API HELPER FUNCTIONS ==========

/**
 * Fetch data from GitHub API with optional token
 * Handles rate limit headers and errors
 */
async function fetchWithToken(url, token) {
    const headers = {};
    if (token && token.trim() !== '') {
        headers['Authorization'] = `token ${token.trim()}`;
    }
    
    const response = await fetch(url, { headers });
    
    // Update rate limit information in UI
    const remaining = response.headers.get('X-RateLimit-Remaining');
    const reset = response.headers.get('X-RateLimit-Reset');
    
    if (remaining) {
        const resetDate = reset ? new Date(parseInt(reset) * 1000).toLocaleTimeString() : 'unknown';
        const tokenStatus = token ? 'with token' : 'no token';
        rateInfoSpan.innerHTML = `📊 Rate limit: ${remaining} requests left (${tokenStatus}) | Resets at: ${resetDate}`;
        
        if (parseInt(remaining) < 10 && !token) {
            rateInfoSpan.style.color = '#e67e22';
        } else {
            rateInfoSpan.style.color = '';
        }
    }
    
    if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    return response.json();
}

/**
 * Fetch all repositories with pagination support
 * Handles users with 100+ repositories by fetching multiple pages
 */
async function fetchAllRepos(username, token) {
    let page = 1;
    let allRepos = [];
    let hasMore = true;
    
    while (hasMore) {
        const url = `https://api.github.com/users/${username}/repos?per_page=100&page=${page}&sort=updated`;
        const data = await fetchWithToken(url, token);
        
        if (!data.length) {
            break;
        }
        
        allRepos = [...allRepos, ...data];
        
        // If we got less than 100 items, this is the last page
        if (data.length < 100) {
            hasMore = false;
        }
        page++;
    }
    
    return allRepos;
}

// ========== DATA PROCESSING ==========

/**
 * Aggregate languages from all repositories
 * Returns top 5 languages + "Other" category
 */
function aggregateLanguages(repos) {
    const languageCount = new Map();
    
    // Count occurrences of each language
    repos.forEach(repo => {
        if (repo.language) {
            languageCount.set(repo.language, (languageCount.get(repo.language) || 0) + 1);
        }
    });
    
    const total = Array.from(languageCount.values()).reduce((a, b) => a + b, 0);
    if (total === 0) return [];
    
    // Sort languages by count (descending)
    const sorted = Array.from(languageCount.entries()).sort((a, b) => b[1] - a[1]);
    const top5 = sorted.slice(0, 5);
    const otherCount = sorted.slice(5).reduce((sum, [, count]) => sum + count, 0);
    
    const result = top5.map(([lang, count]) => ({
        lang,
        percent: (count / total) * 100,
        count
    }));
    
    if (otherCount > 0) {
        result.push({
            lang: 'Other',
            percent: (otherCount / total) * 100,
            count: otherCount
        });
    }
    
    return result;
}

/**
 * Get color for programming language (visual consistency)
 */
function getLanguageColor(language) {
    const colors = {
        'JavaScript': '#f1e05a',
        'Python': '#3572A5',
        'Java': '#b07219',
        'TypeScript': '#3178c6',
        'HTML': '#e34c26',
        'CSS': '#563d7c',
        'C++': '#f34b7d',
        'Ruby': '#701516',
        'Go': '#00ADD8',
        'Swift': '#ffac45',
        'Kotlin': '#A97BFF',
        'Rust': '#dea584',
        'PHP': '#4F5D95',
        'C#': '#178600',
        'Other': '#6c757d'
    };
    return colors[language] || '#1e6f5c';
}

// ========== UI RENDERING FUNCTIONS ==========

/**
 * Render user profile section
 */
function renderProfile(userData) {
    const joinDate = new Date(userData.created_at).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
    
    return `
        <div class="profile-card">
            <div class="avatar">
                <img src="${userData.avatar_url}" alt="${userData.login}'s avatar">
            </div>
            <div class="profile-info">
                <h2>${userData.name || userData.login}</h2>
                <div class="bio">${userData.bio || '🚀 No bio provided'}</div>
                <div class="stats-grid">
                    <div class="stat"><i class="fas fa-code-branch"></i> Repos: ${userData.public_repos}</div>
                    <div class="stat"><i class="fas fa-users"></i> Followers: ${userData.followers}</div>
                    <div class="stat"><i class="fas fa-user-plus"></i> Following: ${userData.following}</div>
                    <div class="stat"><i class="fas fa-calendar"></i> Joined: ${joinDate}</div>
                </div>
                <div class="profile-link">
                    <a href="${userData.html_url}" target="_blank">
                        <i class="fab fa-github"></i> Visit GitHub Profile →
                    </a>
                </div>
            </div>
        </div>
    `;
}

/**
 * Render repository grid
 */
function renderRepos(reposArray) {
    if (!reposArray.length) {
        return '<div class="error-message"><i class="fas fa-folder-open"></i> No repositories match your filter.</div>';
    }
    
    return `
        <div class="repos-grid">
            ${reposArray.map(repo => {
                const updatedDate = new Date(repo.updated_at).toLocaleDateString();
                const langColor = getLanguageColor(repo.language);
                
                return `
                    <div class="repo-card">
                        <div class="repo-name">
                            <i class="fab fa-github-alt"></i>
                            <a href="${repo.html_url}" target="_blank">${repo.name}</a>
                        </div>
                        <div class="repo-desc">
                            ${repo.description || '📁 No description provided'}
                        </div>
                        <div class="repo-meta">
                            <span>
                                <span class="lang-color" style="background: ${langColor};"></span>
                                ${repo.language || 'N/A'}
                            </span>
                            <span><i class="fas fa-star"></i> ${repo.stargazers_count.toLocaleString()}</span>
                            <span><i class="fas fa-code-branch"></i> ${repo.forks_count.toLocaleString()}</span>
                            <span><i class="far fa-calendar-alt"></i> ${updatedDate}</span>
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

/**
 * Render language chart (horizontal bars)
 */
function renderLanguages(languages) {
    if (!languages.length) {
        return '<p>📊 No language data available for this user.</p>';
    }
    
    return `
        <div class="lang-bars">
            ${languages.map(lang => `
                <div class="lang-item">
                    <div class="lang-label">
                        <span><span class="lang-color" style="background: ${getLanguageColor(lang.lang)};"></span> ${lang.lang}</span>
                        <span>${lang.percent.toFixed(1)}%</span>
                    </div>
                    <div class="language-bar-bg">
                        <div class="language-fill" style="width: ${lang.percent}%; background: ${getLanguageColor(lang.lang)};"></div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

/**
 * Apply filter and sort to repositories
 * Core function for interactive filtering/sorting
 */
function applyFilterAndSort() {
    let filtered = [...allRepos];
    
    // Apply text filter
    if (currentFilter.trim() !== '') {
        const lowerFilter = currentFilter.toLowerCase();
        filtered = filtered.filter(repo => 
            repo.name.toLowerCase().includes(lowerFilter)
        );
    }
    
    // Apply sorting
    if (currentSort === 'stars') {
        filtered.sort((a, b) => b.stargazers_count - a.stargazers_count);
    } else if (currentSort === 'name') {
        filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else if (currentSort === 'updated') {
        filtered.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    }
    
    filteredRepos = filtered;
    
    // Update the UI
    const repoContainer = document.getElementById('repoGridContainer');
    if (repoContainer) {
        repoContainer.innerHTML = renderRepos(filteredRepos);
    }
}

/**
 * Build complete dashboard with all sections
 */
function buildDashboard(userData, repos) {
    // Aggregate languages
    languageData = aggregateLanguages(repos);
    
    // Build HTML sections
    const profileHtml = renderProfile(userData);
    
    const controlsHtml = `
        <div class="repo-controls">
            <div class="filter-sort">
                <input type="text" id="filterInput" placeholder="🔍 Filter repositories by name..." value="${currentFilter}">
                <select id="sortSelect">
                    <option value="stars" ${currentSort === 'stars' ? 'selected' : ''}>⭐ Sort by Stars (High to Low)</option>
                    <option value="name" ${currentSort === 'name' ? 'selected' : ''}>📁 Sort by Name (A-Z)</option>
                    <option value="updated" ${currentSort === 'updated' ? 'selected' : ''}>🕒 Recently Updated</option>
                </select>
                <button id="clearFilterBtn" class="clear-btn">
                    <i class="fas fa-times"></i> Clear Filters
                </button>
            </div>
            <button id="copyProfileBtn" class="clear-btn" style="background: #2c5f6e;">
                <i class="fas fa-copy"></i> Copy Profile Link
            </button>
        </div>
    `;
    
    const repoHtml = `<div id="repoGridContainer">${renderRepos(repos)}</div>`;
    const langHtml = `
        <div class="lang-section">
            <h3><i class="fas fa-chart-simple"></i> Top Languages</h3>
            ${renderLanguages(languageData)}
        </div>
    `;
    
    const fullHtml = `
        <div id="profileArea">${profileHtml}</div>
        <div id="repoSection">
            ${controlsHtml}
            ${repoHtml}
        </div>
        <div id="langSection">${langHtml}</div>
    `;
    
    resultsDiv.innerHTML = fullHtml;
    
    // Attach event listeners for interactive elements
    attachRepoEventListeners(userData);
}

/**
 * Attach event listeners for filter, sort, and copy functionality
 */
function attachRepoEventListeners(userData) {
    const filterInput = document.getElementById('filterInput');
    const sortSelect = document.getElementById('sortSelect');
    const clearFilterBtn = document.getElementById('clearFilterBtn');
    const copyProfileBtn = document.getElementById('copyProfileBtn');
    
    // Debounced filter input
    let debounceTimer;
    if (filterInput) {
        filterInput.addEventListener('input', (e) => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                currentFilter = e.target.value;
                applyFilterAndSort();
            }, 300);
        });
    }
    
    // Sort change handler
    if (sortSelect) {
        sortSelect.addEventListener('change', (e) => {
            currentSort = e.target.value;
            applyFilterAndSort();
        });
    }
    
    // Clear filters button
    if (clearFilterBtn) {
        clearFilterBtn.addEventListener('click', () => {
            if (filterInput) filterInput.value = '';
            currentFilter = '';
            applyFilterAndSort();
        });
    }
    
    // Copy profile link button
    if (copyProfileBtn) {
        copyProfileBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(userData.html_url);
            
            // Show temporary feedback
            const originalText = copyProfileBtn.innerHTML;
            copyProfileBtn.innerHTML = '<i class="fas fa-check"></i> Copied!';
            setTimeout(() => {
                copyProfileBtn.innerHTML = originalText;
            }, 2000);
        });
    }
}

// ========== MAIN FETCH FUNCTION ==========

/**
 * Main function to fetch GitHub profile and repositories
 * Handles loading states, errors, and saves to history
 */
async function fetchProfileAndRepos() {
    const username = usernameInput.value.trim();
    if (!username) {
        resultsDiv.innerHTML = '<div class="error-message"><i class="fas fa-exclamation-triangle"></i> Please enter a GitHub username</div>';
        return;
    }
    
    const token = tokenInput.value.trim() || null;
    currentUsername = username;
    allRepos = [];
    filteredRepos = [];
    
    // Show loader, hide previous results
    loaderDiv.style.display = 'block';
    resultsDiv.innerHTML = '';
    
    try {
        // Fetch user profile
        const userUrl = `https://api.github.com/users/${username}`;
        const userData = await fetchWithToken(userUrl, token);
        
        // Fetch all repositories (handles pagination)
        const reposData = await fetchAllRepos(username, token);
        allRepos = reposData;
        filteredRepos = [...allRepos];
        
        // Reset filter/sort state
        currentFilter = '';
        currentSort = 'stars';
        
        // Build the dashboard
        buildDashboard(userData, filteredRepos);
        
        // Add to search history (successful search only)
        addToSearchHistory(username);
        
    } catch (error) {
        console.error('Fetch error:', error);
        
        let errorMessage = '';
        if (error.message.includes('404')) {
            errorMessage = `⚠️ User "${username}" not found on GitHub. Please check the username and try again.`;
        } else if (error.message.includes('403')) {
            errorMessage = `🚫 Rate limit exceeded! Add a personal access token or wait a few minutes.`;
        } else if (error.message.includes('network')) {
            errorMessage = `🌐 Network error. Please check your internet connection.`;
        } else {
            errorMessage = `❌ Error: ${error.message}`;
        }
        
        resultsDiv.innerHTML = `<div class="error-message"><i class="fas fa-exclamation-circle"></i> ${errorMessage}</div>`;
    } finally {
        loaderDiv.style.display = 'none';
    }
}

// ========== EVENT LISTENERS & INITIALIZATION ==========

// Set up event listeners
searchBtn.addEventListener('click', fetchProfileAndRepos);
usernameInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') fetchProfileAndRepos();
});
darkToggle.addEventListener('click', toggleDarkMode);
if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener('click', clearSearchHistory);
}

// Initialize the application
initDarkMode();
loadSearchHistory();

// Load default profile on page load (octocat)
window.addEventListener('load', () => {
    fetchProfileAndRepos();
});