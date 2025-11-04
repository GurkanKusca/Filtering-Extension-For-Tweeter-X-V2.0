console.log("🛡️ Twitter Filter: Content script loaded on", window.location.href);

// Track processed images to avoid re-checking
const processedImages = new WeakSet();
const imageCache = new Map(); // Cache results by URL

let userFilters = [];

// Load user filters
chrome.storage.local.get('userFilters', (result) => {
  userFilters = result.userFilters || [];
  console.log("📋 Loaded filters:", userFilters);
  
  if (userFilters.length > 0) {
    console.log("✅ Starting image monitoring...");
    startMonitoring();
  } else {
    console.log("⚠️ No filters set - not filtering images");
  }
});

// Listen for filter updates
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === "filtersUpdated") {
    chrome.storage.local.get('userFilters', (result) => {
      userFilters = result.userFilters || [];
      console.log("🔄 Filters updated:", userFilters);
      imageCache.clear(); // Clear cache when filters change
    });
  }
});

function startMonitoring() {
  // Check existing images
  processAllImages();
  
  // Monitor for new images (Twitter loads dynamically)
  const observer = new MutationObserver(() => {
    processAllImages();
  });
  
  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
  
  // Also check periodically (backup)
  setInterval(processAllImages, 2000);
}

async function processAllImages() {
  // Find all Twitter images
  const images = document.querySelectorAll('img[src*="twimg.com"]');
  
  for (const img of images) {
    // Skip if already processed
    if (processedImages.has(img)) continue;
    
    // Skip if no src
    if (!img.src || img.src.includes('profile_images')) continue; // Skip profile pics
    
    // Mark as being processed
    processedImages.add(img);
    
    // Check this image
    checkAndReplaceImage(img);
  }
}

async function checkAndReplaceImage(img) {
  const imageUrl = img.src;
  
  // Check cache first
  if (imageCache.has(imageUrl)) {
    const cachedResult = imageCache.get(imageUrl);
    if (cachedResult.should_block) {
      replaceWithPlaceholder(img, cachedResult);
    }
    return;
  }
  
  // Skip if no filters
  if (!userFilters || userFilters.length === 0) return;
  
  try {
    // Ask background script to check with backend
    const result = await chrome.runtime.sendMessage({
      action: "checkImage",
      imageUrl: imageUrl,
      userFilters: userFilters
    });
    
    // Cache result
    imageCache.set(imageUrl, result);
    
    // Replace if should block
    if (result && result.should_block) {
      console.log(`🚫 Replacing filtered image: ${result.reason}`);
      replaceWithPlaceholder(img, result);
    }
    
  } catch (error) {
    console.error("❌ Error checking image:", error);
  }
}

function replaceWithPlaceholder(img, result) {
  // Get original dimensions
  const width = img.offsetWidth || img.naturalWidth || 500;
  const height = img.offsetHeight || img.naturalHeight || 300;
  
  // Create placeholder container
  const placeholder = document.createElement('div');
  placeholder.className = 'twitter-filter-placeholder';
  placeholder.style.cssText = `
    width: ${width}px;
    min-height: ${height}px;
    background: #f0f0f0;
    border: 2px dashed #ccc;
    border-radius: 12px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 20px;
    box-sizing: border-box;
    position: relative;
  `;
  
  // Icon
  const icon = document.createElement('div');
  icon.textContent = '🛡️';
  icon.style.cssText = `
    font-size: 48px;
    margin-bottom: 10px;
  `;
  placeholder.appendChild(icon);
  
  // Main text
  const title = document.createElement('div');
  title.textContent = 'Content Filtered';
  title.style.cssText = `
    font-size: 16px;
    font-weight: bold;
    color: #333;
    margin-bottom: 5px;
  `;
  placeholder.appendChild(title);
  
  // Reason
  const reason = document.createElement('div');
  reason.textContent = result.reason || 'Matched your filters';
  reason.style.cssText = `
    font-size: 13px;
    color: #666;
    margin-bottom: 15px;
    text-align: center;
  `;
  placeholder.appendChild(reason);
  
  // Show button
  const showBtn = document.createElement('button');
  showBtn.textContent = 'Show Anyway';
  showBtn.style.cssText = `
    background: #1da1f2;
    color: white;
    border: none;
    padding: 8px 16px;
    border-radius: 20px;
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    transition: background 0.2s;
  `;
  
  showBtn.onmouseover = () => showBtn.style.background = '#1a8cd8';
  showBtn.onmouseout = () => showBtn.style.background = '#1da1f2';
  
  showBtn.onclick = () => {
    placeholder.replaceWith(img);
    processedImages.delete(img); // Allow re-processing if needed
  };
  
  placeholder.appendChild(showBtn);
  
  // Replace image with placeholder
  img.replaceWith(placeholder);
}

console.log("✅ Content script ready");