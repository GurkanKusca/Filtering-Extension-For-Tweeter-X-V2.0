console.log("🛡️ Twitter Filter: Background script loaded");

let stats = {
  blocked: 0,
  checked: 0
};

// Load stats
chrome.storage.local.get(['blockedCount', 'checkedCount'], (result) => {
  stats.blocked = result.blockedCount || 0;
  stats.checked = result.checkedCount || 0;
});

// Handle messages from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "checkImage") {
    handleImageCheck(message.imageUrl, message.userFilters)
      .then(result => {
        sendResponse(result);
        
        // Update stats
        stats.checked++;
        if (result.should_block) {
          stats.blocked++;
        }
        chrome.storage.local.set({ 
          blockedCount: stats.blocked,
          checkedCount: stats.checked 
        });
      })
      .catch(error => {
        console.error("❌ Error:", error);
        sendResponse({ should_block: false, error: error.message });
      });
    
    return true; // Keep channel open for async
  }
});

async function handleImageCheck(imageUrl, userFilters) {
  console.log(`🔍 Checking: ${imageUrl.substring(0, 50)}...`);
  
  // Skip if no filters
  if (!userFilters || userFilters.length === 0) {
    console.log("⚠️ No filters set");
    return { should_block: false, reason: "No filters set" };
  }

  try {
    const response = await fetch('http://localhost:5000/filter-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_url: imageUrl,
        user_filters: userFilters
      })
    });

    if (!response.ok) {
      throw new Error(`Backend error: ${response.status}`);
    }

    const result = await response.json();
    
    if (result.should_block) {
      console.log(`🚫 BLOCKED: ${result.reason} (${(result.confidence * 100).toFixed(1)}%)`);
    } else {
      console.log(`✅ ALLOWED: ${result.reason}`);
    }

    return result;

  } catch (error) {
    console.error("❌ Backend error:", error.message);
    return { 
      should_block: false, 
      reason: "Backend error",
      error: error.message 
    };
  }
}