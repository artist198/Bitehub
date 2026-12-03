"use strict";

/* =========================================================
   BITEBOT AI CHATBOT — CAMPUS CANTEEN CONCIERGE
   ========================================================= */

(function () {
    const STORAGE_KEY_CHAT = "bitebot_chat_history_v1";
    const STORAGE_KEY_KEY = "bitebot_gemini_api_key";
    const STORAGE_KEY_SOUND = "bitebot_sound_enabled";

    // Application state reference bridge
    function getHub() {
        return window.BiteHub || {
            db: { foods: [], cart: [], orders: [], wallet: 350, canteen: { open: true, name: "College Canteen" }, special: { foodId: 2 } },
            add: () => {},
            money: (v) => "₹" + Number(v || 0).toFixed(0),
            setPage: (p) => { location.hash = p; },
            toast: (m) => alert(m),
            persist: () => {},
            render: () => {}
        };
    }

    // Audio synthesizer for pleasant micro-chimes (zero external assets needed)
    function playSound(type) {
        if (localStorage.getItem(STORAGE_KEY_SOUND) === "false") return;
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return;
            const ctx = new AudioContext();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);

            if (type === "message") {
                osc.type = "sine";
                osc.frequency.setValueAtTime(520, ctx.currentTime);
                osc.frequency.exponentialRampToValueAtTime(780, ctx.currentTime + 0.14);
                gain.gain.setValueAtTime(0.06, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
                osc.start();
                osc.stop(ctx.currentTime + 0.22);
            } else if (type === "cart") {
                osc.type = "triangle";
                osc.frequency.setValueAtTime(440, ctx.currentTime);
                osc.frequency.setValueAtTime(660, ctx.currentTime + 0.08);
                osc.frequency.setValueAtTime(880, ctx.currentTime + 0.16);
                gain.gain.setValueAtTime(0.07, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
                osc.start();
                osc.stop(ctx.currentTime + 0.3);
            }
        } catch (e) {
            // Audio context gesture restrictions handled gracefully
        }
    }

    /* =========================================================
       DOM CREATION & INJECTION
       ========================================================= */
    function injectChatbotUI() {
        if (document.getElementById("bitebot-container")) return;

        const container = document.createElement("div");
        container.id = "bitebot-container";

        container.innerHTML = `
            <!-- Floating Launcher & Teaser -->
            <div class="bitebot-launcher-wrap" id="bitebotLauncherWrap">
                <div class="bitebot-teaser" id="bitebotTeaser">
                    <span class="bitebot-teaser-icon">🤖</span>
                    <div class="bitebot-teaser-text">
                        <b>Hungry between classes?</b>
                        <span>Ask BiteBot for food combos, cart & order updates!</span>
                    </div>
                    <button class="bitebot-teaser-close" id="bitebotTeaserClose" aria-label="Dismiss">×</button>
                </div>
                <button class="bitebot-launcher-btn" id="bitebotLauncherBtn" aria-label="Open AI Assistant">
                    <div class="bitebot-launcher-avatar">
                        <span class="bitebot-pulse-ring"></span>
                        🤖
                    </div>
                    <div class="bitebot-launcher-label">
                        <b>Ask BiteBot</b>
                        <small>AI Canteen Concierge</small>
                    </div>
                    <span class="bitebot-launcher-unread" id="bitebotUnread">1</span>
                </button>
            </div>

            <!-- Chat Window -->
            <div class="bitebot-window" id="bitebotWindow" role="dialog" aria-labelledby="bitebotTitle">
                <!-- Header -->
                <div class="bitebot-header">
                    <div class="bitebot-header-info">
                        <div class="bitebot-header-avatar">
                            🤖
                            <span class="bitebot-online-dot"></span>
                        </div>
                        <div class="bitebot-header-text">
                            <h3 id="bitebotTitle">BiteBot AI <span class="bitebot-badge-tag">ONLINE</span></h3>
                            <p id="bitebotHeaderSub">Campus Canteen Concierge · Instant Food Help</p>
                        </div>
                    </div>
                    <div class="bitebot-header-actions">
                        <button class="bitebot-icon-btn" id="bitebotSettingsBtn" title="AI Settings & API Key">⚙️</button>
                        <button class="bitebot-icon-btn" id="bitebotClearBtn" title="Clear Chat History">🧹</button>
                        <button class="bitebot-icon-btn" id="bitebotExpandBtn" title="Expand / Shrink Window">⛶</button>
                        <button class="bitebot-icon-btn" id="bitebotCloseBtn" title="Close Chat Window">✕</button>
                    </div>
                </div>

                <!-- Settings Drawer -->
                <div class="bitebot-settings-panel" id="bitebotSettingsPanel">
                    <h4>
                        <span>⚙️ BiteBot Assistant Preferences</span>
                    </h4>
                    <div class="bitebot-setting-row">
                        <span>Sound Chimes</span>
                        <input type="checkbox" id="bitebotSoundToggle" checked>
                    </div>
                    <div class="bitebot-setting-row">
                        <span>AI Engine Mode</span>
                        <select id="bitebotEngineSelect" style="font-size:11px; padding:3px 6px; border-radius:6px; border:1px solid var(--bb-line); background:var(--bb-bg); color:var(--bb-ink);">
                            <option value="builtin">Built-in Neural Rules (Instant & Offline)</option>
                            <option value="gemini">Google Gemini LLM (Hybrid AI)</option>
                        </select>
                    </div>
                    <div id="bitebotGeminiRow" style="display:none; flex-direction:column; gap:4px; margin-top:4px;">
                        <span style="font-size:11px; color:var(--bb-muted);">Gemini API Key (saved securely in your browser):</span>
                        <div class="bitebot-key-input-row">
                            <input type="password" id="bitebotApiKeyInput" placeholder="AIzaSy...">
                            <button class="bitebot-key-btn" id="bitebotSaveKeyBtn">Save</button>
                        </div>
                    </div>
                </div>

                <!-- Messages Container -->
                <div class="bitebot-messages" id="bitebotMessages"></div>

                <!-- Quick Suggestion Chips -->
                <div class="bitebot-chips-bar" id="bitebotChipsBar">
                    <button class="bitebot-chip" data-prompt="What is today's special?">🌟 Today's Special</button>
                    <button class="bitebot-chip" data-prompt="Find me meals under ₹50">💰 Meals under ₹50</button>
                    <button class="bitebot-chip" data-prompt="Track my order">📦 Track Order</button>
                    <button class="bitebot-chip" data-prompt="What is my wallet balance?">🪙 Wallet Balance</button>
                    <button class="bitebot-chip" data-prompt="Show my cart">🛒 View Cart</button>
                    <button class="bitebot-chip" data-prompt="Recommend crispy dosas">🥞 Dosas</button>
                    <button class="bitebot-chip" data-prompt="Need hot tea or coffee">☕ Hot Drinks</button>
                    <button class="bitebot-chip" data-prompt="Quick snack for 10 min break">⏰ 10-Min Break Food</button>
                    <button class="bitebot-chip" data-prompt="Is the canteen open?">❓ Canteen Status</button>
                </div>

                <!-- Input Box -->
                <div class="bitebot-input-area">
                    <form class="bitebot-input-box" id="bitebotForm">
                        <button type="button" class="bitebot-mic-btn" id="bitebotMicBtn" title="Speak with Voice">🎙️</button>
                        <input type="text" class="bitebot-input" id="bitebotInput" placeholder="Ask about food, combos, orders, wallet..." autocomplete="off">
                        <button type="submit" class="bitebot-send-btn" id="bitebotSendBtn" title="Send message">➤</button>
                    </form>
                    <div class="bitebot-footer-hint">
                        <span>Press <kbd>Enter</kbd> to ask · Supports Voice & 1-Click Ordering</span>
                        <span><kbd>Ctrl</kbd> + <kbd>/</kbd> to toggle</span>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(container);
        setupEvents();
        loadHistory();
    }

    /* =========================================================
       CHAT HISTORY & UI STATE
       ========================================================= */
    let chatHistory = [];
    let isWaiting = false;

    function saveHistory() {
        try {
            // Keep recent 25 messages
            const slice = chatHistory.slice(-25);
            sessionStorage.setItem(STORAGE_KEY_CHAT, JSON.stringify(slice));
        } catch (e) {}
    }

    function loadHistory() {
        const messagesEl = document.getElementById("bitebotMessages");
        if (!messagesEl) return;
        messagesEl.innerHTML = "";

        try {
            const raw = sessionStorage.getItem(STORAGE_KEY_CHAT);
            if (raw) {
                chatHistory = JSON.parse(raw);
            }
        } catch (e) {
            chatHistory = [];
        }

        if (!chatHistory || !chatHistory.length) {
            // Initial Welcome Message
            chatHistory = [
                {
                    sender: "bot",
                    text: `👋 **Welcome to BiteHub!** I'm **BiteBot**, your AI campus food assistant.\n\nHere are some things I can do for you in a snap:\n- 🍽️ **Recommend delicious dishes** & combos for your budget\n- 🛒 **Add items directly to your cart** with 1-click\n- 📦 **Track your live order** and kitchen preparation status\n- 🪙 **Check your student wallet** balance and top-up\n- ⏰ **Suggest quick bites** for your 10-minute lecture breaks\n\nWhat are you craving right now?`,
                    time: formatTime(new Date()),
                    cards: []
                }
            ];
            saveHistory();
        }

        chatHistory.forEach(msg => renderMessageToDOM(msg, false));
        scrollBottom();
    }

    function formatTime(d) {
        return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }

    function scrollBottom() {
        const el = document.getElementById("bitebotMessages");
        if (el) {
            el.scrollTop = el.scrollHeight;
        }
    }

    /* =========================================================
       MESSAGE RENDERING
       ========================================================= */
    function renderMessageToDOM(msg, shouldAnimate = true) {
        const messagesEl = document.getElementById("bitebotMessages");
        if (!messagesEl) return;

        const row = document.createElement("div");
        row.className = `bitebot-msg ${msg.sender === "user" ? "bitebot-msg-user" : "bitebot-msg-bot"}`;

        const avatar = document.createElement("div");
        avatar.className = "bitebot-msg-avatar";
        avatar.textContent = msg.sender === "user" ? "👤" : "🤖";

        const bubbleWrap = document.createElement("div");
        bubbleWrap.className = "bitebot-bubble-wrap";

        const bubble = document.createElement("div");
        bubble.className = "bitebot-bubble";
        bubble.innerHTML = parseMarkdown(msg.text);

        bubbleWrap.appendChild(bubble);

        // Render interactive cards if any attached
        if (msg.cards && msg.cards.length) {
            msg.cards.forEach(card => {
                const cardEl = renderCard(card);
                if (cardEl) bubbleWrap.appendChild(cardEl);
            });
        }

        const time = document.createElement("span");
        time.className = "bitebot-msg-time";
        time.textContent = msg.time || formatTime(new Date());
        bubbleWrap.appendChild(time);

        row.appendChild(avatar);
        row.appendChild(bubbleWrap);

        messagesEl.appendChild(row);

        if (shouldAnimate) {
            scrollBottom();
        }
    }

    function parseMarkdown(text) {
        if (!text) return "";
        let res = text
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
            .replace(/\*(.*?)\*/g, "<em>$1</em>")
            .replace(/\n/g, "<br>");
        return res;
    }

    /* =========================================================
       INTERACTIVE CARD BUILDERS
       ========================================================= */
    function renderCard(card) {
        const hub = getHub();

        if (card.type === "food") {
            const food = card.food;
            const el = document.createElement("div");
            el.className = "bitebot-food-card";
            el.innerHTML = `
                <div class="bitebot-food-card-top">
                    <img class="bitebot-food-card-img" src="images/${food.image || 'upma.jpg'}" alt="${food.name}" onerror="this.src='images/upma.jpg'">
                    <div class="bitebot-food-card-details">
                        <h4>${food.name}</h4>
                        <div class="bitebot-food-meta">
                            <span>${food.category}</span>
                            <span>•</span>
                            <span class="bitebot-food-rating">★ ${food.rating || '4.5'}</span>
                        </div>
                        <div class="bitebot-food-price-row">
                            <span class="bitebot-food-price">${hub.money(food.price)}</span>
                            <button class="bitebot-add-btn" data-food-id="${food.id}">
                                <span>+ Add to Cart</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;
            const btn = el.querySelector(".bitebot-add-btn");
            btn.onclick = () => {
                hub.add(food.id);
                playSound("cart");
                btn.classList.add("added");
                btn.innerHTML = "<span>✓ Added</span>";
                setTimeout(() => {
                    btn.classList.remove("added");
                    btn.innerHTML = "<span>+ Add to Cart</span>";
                }, 1600);
            };
            return el;
        }

        if (card.type === "carousel") {
            const el = document.createElement("div");
            el.className = "bitebot-food-carousel";
            card.items.forEach(food => {
                const item = document.createElement("div");
                item.className = "bitebot-carousel-item";
                item.innerHTML = `
                    <img class="bitebot-carousel-img" src="images/${food.image || 'upma.jpg'}" alt="${food.name}" onerror="this.src='images/upma.jpg'">
                    <div class="bitebot-carousel-body">
                        <h5>${food.name}</h5>
                        <div style="font-size:10px; color:var(--bb-muted);">★ ${food.rating} · ${food.category}</div>
                        <span class="bitebot-carousel-price">${hub.money(food.price)}</span>
                        <button class="bitebot-carousel-btn" data-cid="${food.id}">+ Add</button>
                    </div>
                `;
                const addBtn = item.querySelector(".bitebot-carousel-btn");
                addBtn.onclick = () => {
                    hub.add(food.id);
                    playSound("cart");
                    addBtn.textContent = "✓ Added";
                    setTimeout(() => { addBtn.textContent = "+ Add"; }, 1400);
                };
                el.appendChild(item);
            });
            return el;
        }

        if (card.type === "order") {
            const order = card.order;
            const el = document.createElement("div");
            el.className = "bitebot-order-card";

            const steps = ["Placed", "Accepted", "Preparing", "Ready"];
            const currentIdx = getStepIndex(order.status);
            const fillWidth = Math.min(100, Math.max(0, (currentIdx / (steps.length - 1)) * 100));

            el.innerHTML = `
                <div class="bitebot-order-header">
                    <span class="bitebot-order-id">#BH${String(order.id).padStart(4, "0")}</span>
                    <span class="bitebot-status-tag ${order.status.toLowerCase().includes('ready') ? 'ready' : (order.status === 'Completed' ? 'completed' : '')}">
                        ${order.status}
                    </span>
                </div>
                <div class="bitebot-steps">
                    <div class="bitebot-step-line">
                        <div class="bitebot-step-line-fill" style="width: ${fillWidth}%;"></div>
                    </div>
                    ${steps.map((st, i) => `
                        <div class="bitebot-step-node ${i <= currentIdx ? (i === currentIdx ? 'active' : 'done') : ''}" title="${st}">
                            ${i < currentIdx ? '✓' : (i + 1)}
                        </div>
                    `).join('')}
                </div>
                <div class="bitebot-order-items-list">
                    <strong>Items:</strong> ${(order.items || []).map(i => `${i.name || i} × ${i.quantity || 1}`).join(", ")}
                </div>
                <div style="font-size:11px; color:var(--bb-muted); display:flex; justify-content:space-between; margin-bottom:6px;">
                    <span>Pickup: <b>${order.pickup_time || "Next Free Period"}</b></span>
                    <span>Total: <b>${hub.money(order.total)}</b></span>
                </div>
                <button class="bitebot-order-cta-btn">View My Orders Page →</button>
            `;
            el.querySelector(".bitebot-order-cta-btn").onclick = () => {
                hub.setPage("orders");
                toggleWindow(false);
            };
            return el;
        }

        if (card.type === "wallet") {
            const el = document.createElement("div");
            el.className = "bitebot-wallet-card";
            el.innerHTML = `
                <div class="bitebot-wallet-card-head">
                    <span>🪙 Campus Student Wallet</span>
                    <span>Live Balance</span>
                </div>
                <div class="bitebot-wallet-bal" id="bitebotWalletCardBal">${hub.money(hub.db.wallet)}</div>
                <div style="font-size:11px; opacity:0.88; margin-bottom:8px;">Instant 1-Click Demo Recharge:</div>
                <div class="bitebot-recharge-btns">
                    <button class="bitebot-recharge-btn" data-amt="50">+ ₹50</button>
                    <button class="bitebot-recharge-btn" data-amt="100">+ ₹100</button>
                    <button class="bitebot-recharge-btn" data-amt="200">+ ₹200</button>
                </div>
            `;
            el.querySelectorAll(".bitebot-recharge-btn").forEach(b => {
                b.onclick = () => {
                    const amt = Number(b.dataset.amt);
                    hub.db.wallet = Number(hub.db.wallet || 0) + amt;
                    hub.db.transactions = hub.db.transactions || [];
                    hub.db.transactions.unshift({
                        id: (hub.db.transactions.length ? Math.max(...hub.db.transactions.map(t=>t.id||0)) : 0) + 1,
                        type: "credit",
                        amount: amt,
                        note: "BiteBot AI instant recharge",
                        date: "Just now"
                    });
                    hub.persist();
                    hub.render();
                    playSound("cart");
                    const balEl = el.querySelector("#bitebotWalletCardBal");
                    if (balEl) balEl.textContent = hub.money(hub.db.wallet);
                    b.textContent = "✓ Added!";
                    setTimeout(() => { b.textContent = `+ ₹${amt}`; }, 1200);
                };
            });
            return el;
        }

        if (card.type === "cart") {
            const el = document.createElement("div");
            el.className = "bitebot-cart-card";
            const items = hub.db.cart || [];
            const cartTotal = items.reduce((s, it) => s + (Number(it.price || 0) * Number(it.qty || 1)), 0);

            el.innerHTML = `
                <h4>
                    <span>🛒 Your Current Cart</span>
                    <span style="font-size:11px; font-weight:normal; color:var(--bb-muted);">${items.length} unique item${items.length === 1 ? '' : 's'}</span>
                </h4>
                <div class="bitebot-cart-items-rows">
                    ${items.length ? items.map(it => `
                        <div class="bitebot-cart-item-row">
                            <span>${it.name} × ${it.qty}</span>
                            <b>${hub.money(it.price * it.qty)}</b>
                        </div>
                    `).join('') : '<div style="color:var(--bb-muted);">No items in cart yet.</div>'}
                </div>
                <div class="bitebot-cart-total-row">
                    <span>Subtotal:</span>
                    <span>${hub.money(cartTotal)}</span>
                </div>
                ${items.length ? '<button class="bitebot-cart-action-btn">Proceed to Checkout →</button>' : ''}
            `;
            const actBtn = el.querySelector(".bitebot-cart-action-btn");
            if (actBtn) {
                actBtn.onclick = () => {
                    hub.setPage("cart");
                    toggleWindow(false);
                };
            }
            return el;
        }

        return null;
    }

    function getStepIndex(status) {
        if (!status) return 0;
        const s = status.toLowerCase();
        if (s.includes("ready")) return 3;
        if (s.includes("prepar")) return 2;
        if (s.includes("accept")) return 1;
        if (s.includes("complete")) return 3;
        return 0;
    }

    /* =========================================================
       SHOW / HIDE TYPING INDICATOR
       ========================================================= */
    function showTyping() {
        const messagesEl = document.getElementById("bitebotMessages");
        if (!messagesEl) return;
        removeTyping();

        const row = document.createElement("div");
        row.id = "bitebotTypingRow";
        row.className = "bitebot-msg bitebot-msg-bot";
        row.innerHTML = `
            <div class="bitebot-msg-avatar">🤖</div>
            <div class="bitebot-typing">
                <span class="bitebot-dot"></span>
                <span class="bitebot-dot"></span>
                <span class="bitebot-dot"></span>
            </div>
        `;
        messagesEl.appendChild(row);
        scrollBottom();
    }

    function removeTyping() {
        const el = document.getElementById("bitebotTypingRow");
        if (el) el.remove();
    }

    /* =========================================================
       INTELLIGENT NATURAL LANGUAGE AI ENGINE
       ========================================================= */
    async function processUserPrompt(promptText) {
        const query = promptText.trim();
        if (!query || isWaiting) return;

        // Add user message to state & DOM
        const userMsg = {
            sender: "user",
            text: query,
            time: formatTime(new Date()),
            cards: []
        };
        chatHistory.push(userMsg);
        saveHistory();
        renderMessageToDOM(userMsg, true);

        isWaiting = true;
        showTyping();

        // Check if Gemini API key mode is enabled
        const engineSelect = document.getElementById("bitebotEngineSelect");
        const apiKey = localStorage.getItem(STORAGE_KEY_KEY) || "";

        if (engineSelect && engineSelect.value === "gemini" && apiKey) {
            try {
                const response = await callGeminiAPI(query, apiKey);
                removeTyping();
                isWaiting = false;
                handleBotResponse(response.text, response.cards);
                return;
            } catch (err) {
                console.warn("Gemini call failed, falling back to local engine:", err);
            }
        }

        // Simulate fast, natural typing delay (250 - 500ms)
        setTimeout(() => {
            removeTyping();
            isWaiting = false;
            const result = generateSmartLocalResponse(query);
            handleBotResponse(result.text, result.cards);
        }, 320);
    }

    function handleBotResponse(text, cards = []) {
        playSound("message");
        const botMsg = {
            sender: "bot",
            text,
            time: formatTime(new Date()),
            cards
        };
        chatHistory.push(botMsg);
        saveHistory();
        renderMessageToDOM(botMsg, true);
    }

    /* =========================================================
       BUILT-IN INTELLIGENCE & FOOD REASONING ENGINE
       ========================================================= */
    function generateSmartLocalResponse(input) {
        const hub = getHub();
        const q = input.toLowerCase().trim();
        const db = hub.db;
        const foods = db.foods || [];

        // 1. GREETINGS & CASUAL
        if (/^(hi|hello|hey|yo|hola|namaste|good morning|good afternoon|good evening)\b/.test(q)) {
            const isOpen = db.canteen?.open;
            return {
                text: `Hello there! 👋 I'm **BiteBot**, ready to assist with your canteen hunger.\n\n${isOpen ? '🟢 **Canteen is Open** and dishes are ready for fast pickup!' : '🔴 **Canteen is currently Closed** (demo mode available).'}\n\nWhat would you like to explore today? Check Today's Special or ask for food under a budget!`,
                cards: []
            };
        }

        if (/\b(who are you|what are you|what can you do|help|commands|features)\b/.test(q)) {
            return {
                text: `I'm **BiteBot**, your AI campus food concierge! Here is what I can do for you:\n\n- **1-Click Ordering:** Say *"Add masala dosa to cart"* or *"Order 2 filter coffees"*\n- **Budget Optimizer:** Say *"Find meals under ₹50"* or *"Combos for ₹80"*\n- **Live Tracking:** Say *"Track my order"* to see live kitchen preparation\n- **Wallet Help:** Say *"Wallet balance"* or recharge with 1 click\n- **Cravings & Diet:** Ask for *"Crispy dosas"*, *"Hot tea"*, *"Traditional meals"*, or *"Fast breakfast"*\n- **Today's Special:** Ask *"What's today's special?"*`,
                cards: []
            };
        }

        // 2. TODAY'S SPECIAL
        if (/\b(special|today's special|todays special|chef special|featured)\b/.test(q)) {
            const specialId = db.special?.foodId || 2;
            const specialFood = foods.find(f => f.id === specialId) || foods[1] || foods[0];
            if (specialFood) {
                return {
                    text: `🌟 **Today's Canteen Special is ${specialFood.name}!**\nFreshly prepared in the kitchen, crisp & flavorful. Only **${hub.money(specialFood.price)}** (Rating: ★ ${specialFood.rating}).\n\nWould you like me to add it to your cart?`,
                    cards: [{ type: "food", food: specialFood }]
                };
            }
        }

        // 3. CANTEEN STATUS
        if (/\b(open|closed|timing|hours|is canteen open|canteen status)\b/.test(q)) {
            const isOpen = db.canteen?.open;
            const cName = db.canteen?.name || "College Canteen";
            return {
                text: isOpen
                    ? `🟢 **${cName} is currently OPEN!**\nOrders are being accepted and the kitchen is preparing food. Average pickup wait time is ~5–10 minutes between periods.`
                    : `🔴 **${cName} is currently CLOSED.**\nYou can view the menu, but placing orders will be available once the canteen reopens! (Tip: Switch canteen status in Admin Demo anytime).`,
                cards: []
            };
        }

        // 4. ORDER TRACKING & STATUS
        if (/\b(track|where is my food|order status|my order|order #|pickup status)\b/.test(q)) {
            const orders = db.orders || [];
            if (!orders.length) {
                return {
                    text: `📦 You haven't placed any orders yet today! Browse our menu and place an order to track live kitchen preparation here.`,
                    cards: []
                };
            }
            // Find active order or the latest one
            const activeOrder = orders.find(o => ["Pending", "Accepted", "Preparing", "Ready for Pickup"].includes(o.status)) || orders[0];
            return {
                text: `📦 **Live Status for Order #BH${String(activeOrder.id).padStart(4, "0")}**:\nStatus: **${activeOrder.status}**\nTotal: **${hub.money(activeOrder.total)}** · Pickup: **${activeOrder.pickup_time || 'Next Free Period'}**`,
                cards: [{ type: "order", order: activeOrder }]
            };
        }

        // 5. WALLET & RECHARGE
        if (/\b(wallet|balance|my money|recharge|top up|coins)\b/.test(q)) {
            const bal = db.wallet || 0;
            return {
                text: `🪙 **Your Student Wallet Balance is ${hub.money(bal)}**.\n\nYou can use your wallet to pay instantly with zero queue delay at the counter. Recharge below with 1-click:`,
                cards: [{ type: "wallet" }]
            };
        }

        // 6. DIRECT ADD TO CART VIA NATURAL LANGUAGE
        // Matches "add 2 masala dosa", "add tea and vada", "order cheese dosa", "buy lemon rice"
        const addMatch = q.match(/\b(add|order|buy|get me|want)\s+(?:(\d+)\s+)?([a-z\s&]+?)(?:\s+to\s+cart|\s+please|$)/i);
        if (addMatch && !q.includes("budget") && !q.includes("under")) {
            const requestedQty = parseInt(addMatch[2], 10) || 1;
            const requestedFoodName = addMatch[3].trim().toLowerCase();

            // Find matching food
            const matchedFood = foods.find(f =>
                f.name.toLowerCase() === requestedFoodName ||
                requestedFoodName.includes(f.name.toLowerCase()) ||
                f.name.toLowerCase().includes(requestedFoodName)
            );

            if (matchedFood) {
                if (!db.canteen?.open) {
                    return {
                        text: `⚠️ The canteen is currently closed, so I cannot add **${matchedFood.name}** to your cart right now.`,
                        cards: []
                    };
                }
                for (let i = 0; i < requestedQty; i++) {
                    hub.add(matchedFood.id);
                }
                playSound("cart");
                return {
                    text: `✅ Added **${requestedQty}× ${matchedFood.name}** (${hub.money(matchedFood.price * requestedQty)}) to your cart!\n\nYour cart now has **${db.cart.reduce((s,i)=>s+i.qty,0)} items** (Subtotal: ${hub.money(db.cart.reduce((s,i)=>s+i.price*i.qty,0))}).`,
                    cards: [{ type: "cart" }]
                };
            }
        }

        // 7. VIEW / SHOW CART
        if (/\b(my cart|show cart|view cart|what's in my cart|cart total|checkout)\b/.test(q)) {
            const cartItems = db.cart || [];
            if (!cartItems.length) {
                return {
                    text: `🛒 **Your cart is currently empty!**\nWould you like me to recommend some popular South Indian classics or Today's Special?`,
                    cards: []
                };
            }
            return {
                text: `🛒 **Here is what's in your cart right now:**`,
                cards: [{ type: "cart" }]
            };
        }

        // 8. CLEAR CART
        if (/\b(clear cart|empty cart|delete cart|remove all)\b/.test(q)) {
            db.cart = [];
            hub.persist();
            hub.render();
            return {
                text: `🗑️ **Your cart has been cleared.** Ready for a fresh start!`,
                cards: []
            };
        }

        // 9. BUDGET / MEAL FINDER
        // Matches "under 50", "budget 80", "for 60 rs", "cheapest"
        const budgetMatch = q.match(/\b(?:under|within|budget|for|limit|less than)\s*(?:₹|rs\.?|inr)?\s*(\d+)/i) || (q.includes("cheapest") ? ["", "40"] : null);
        if (budgetMatch) {
            const budget = parseInt(budgetMatch[1], 10);
            const affordable = foods.filter(f => f.available && f.price <= budget);

            if (!affordable.length) {
                return {
                    text: `Hmm, our lowest priced item starts at ₹15 (Tea). Try asking for meals under ₹50 or ₹80!`,
                    cards: []
                };
            }

            // Find smart combos (2 items that sum to <= budget)
            const combos = [];
            for (let i = 0; i < affordable.length; i++) {
                for (let j = i + 1; j < affordable.length; j++) {
                    const sum = affordable[i].price + affordable[j].price;
                    if (sum <= budget) {
                        combos.push({
                            items: [affordable[i], affordable[j]],
                            sum
                        });
                    }
                }
            }

            let responseText = `💡 **Best choices under ${hub.money(budget)}:**\nI found **${affordable.length} individual items** fitting your budget.`;
            if (combos.length) {
                const bestCombo = combos.sort((a,b) => b.sum - a.sum)[0];
                responseText += `\n\n🎯 **Recommended Combo:** **${bestCombo.items[0].name}** (${hub.money(bestCombo.items[0].price)}) + **${bestCombo.items[1].name}** (${hub.money(bestCombo.items[1].price)}) = **${hub.money(bestCombo.sum)}**!`;
            }

            return {
                text: responseText,
                cards: [{ type: "carousel", items: affordable.slice(0, 6) }]
            };
        }

        // 10. TIMETABLE / QUICK 10-MIN BREAK FOOD
        if (/\b(break|timetable|interval|quick snack|in a rush|fast food|10 min)\b/.test(q)) {
            const fastItems = foods.filter(f => ["Tea", "Filter Coffee", "Medu Vada", "Plain Idli", "Upma"].includes(f.name));
            return {
                text: `⏰ **Quick Grab-and-Go for Short Breaks!**\nThese items require virtually zero waiting time so you can eat and head straight to your next lecture:`,
                cards: [{ type: "carousel", items: fastItems }]
            };
        }

        // 11. CATEGORY / TASTE SEARCHES
        // Dosa
        if (/\b(dosa|dosas|roast)\b/.test(q)) {
            const dosas = foods.filter(f => f.category === "Dosa");
            return {
                text: `🥞 **Crispy & Golden Dosas!**\nWe serve freshly made Dosas with coconut chutney and piping hot sambar. Here are our top picks:`,
                cards: [{ type: "carousel", items: dosas }]
            };
        }

        // Drinks / Beverages
        if (/\b(tea|coffee|drink|drinks|beverage|chai)\b/.test(q)) {
            const drinks = foods.filter(f => f.category === "Drinks");
            return {
                text: `☕ **Campus Hot Brews & Beverages:**\nNothing beats fresh filter coffee or ginger tea before class!`,
                cards: [{ type: "carousel", items: drinks }]
            };
        }

        // Idli & Vada
        if (/\b(idli|vada|idly|wada)\b/.test(q)) {
            const items = foods.filter(f => ["Idli", "Vada"].includes(f.category));
            return {
                text: `⚪ **Steamy Idlis & Crunchy Vadas:**\nSoft, healthy, and served with traditional South Indian chutneys:`,
                cards: [{ type: "carousel", items: items }]
            };
        }

        // Meals & Rice
        if (/\b(meal|meals|lunch|rice|curd rice|lemon rice|tomato rice)\b/.test(q)) {
            const meals = foods.filter(f => f.category === "Meals");
            return {
                text: `🍛 **Wholesome Lunch & Meals:**\nHearty, nutritious, and authentic South Indian lunch options:`,
                cards: [{ type: "carousel", items: meals }]
            };
        }

        // Traditional (Appam, Puttu, Poori)
        if (/\b(traditional|puttu|appam|poori|stew|kadala)\b/.test(q)) {
            const trad = foods.filter(f => f.category === "Traditional");
            return {
                text: `🥥 **Kerala & South Indian Traditional Delights:**\nAuthentic Puttu, Appam with vegetable stew, and Poori Masala:`,
                cards: [{ type: "carousel", items: trad }]
            };
        }

        // Uttapam
        if (/\b(uttapam|uthappam)\b/.test(q)) {
            const utts = foods.filter(f => f.category === "Uttapam");
            return {
                text: `🫓 **Thick & Savory Uttapams:**\nLoaded with onions, mixed vegetables, or cheese:`,
                cards: [{ type: "carousel", items: utts }]
            };
        }

        // Top Rated / Popular
        if (/\b(best|popular|top rated|recommend|favorite|famous)\b/.test(q)) {
            const topRated = [...foods].sort((a,b) => parseFloat(b.rating) - parseFloat(a.rating)).slice(0, 5);
            return {
                text: `⭐ **Top Rated Student Favorites!**\nThese dishes have the highest student ratings in BiteHub:`,
                cards: [{ type: "carousel", items: topRated }]
            };
        }

        // 12. FUZZY SEARCH MATCH
        const matched = foods.filter(f =>
            f.name.toLowerCase().includes(q) ||
            f.category.toLowerCase().includes(q)
        );

        if (matched.length > 0) {
            return {
                text: `🔍 I found **${matched.length} item${matched.length === 1 ? '' : 's'}** matching "${hub.esc(input)}":`,
                cards: matched.length === 1 ? [{ type: "food", food: matched[0] }] : [{ type: "carousel", items: matched }]
            };
        }

        // 13. FRIENDLY FALLBACK WITH CONTEXT
        return {
            text: `I'm not completely sure about that, but as your campus food buddy, I can help you find meals, check today's specials, track your orders, or manage your wallet.\n\nTry clicking any of the suggestion chips below or asking *"What can I get for ₹50?"*!`,
            cards: []
        };
    }

    /* =========================================================
       OPTIONAL GOOGLE GEMINI API INTEGRATION
       ========================================================= */
    async function callGeminiAPI(userPrompt, apiKey) {
        const hub = getHub();
        const db = hub.db;
        const foodsSummary = (db.foods || []).map(f => `${f.name} (${f.category}, ₹${f.price}, rating ${f.rating})`).join("; ");
        const cartSummary = (db.cart || []).map(i => `${i.name} x${i.qty}`).join(", ") || "empty";

        const systemPrompt = `You are BiteBot, a witty, helpful AI campus canteen assistant for BiteHub college canteen.
Canteen Name: ${db.canteen?.name || 'College Canteen'}.
Status: ${db.canteen?.open ? 'OPEN' : 'CLOSED'}.
Today's Special Food ID: ${db.special?.foodId || 2}.
User's Wallet Balance: ₹${db.wallet}.
Current Cart Items: ${cartSummary}.
Live Menu Items: ${foodsSummary}.
Answer concisely, warmly, and helpfully. If recommending food, mention the exact names and prices.`;

        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

        const payload = {
            contents: [
                {
                    role: "user",
                    parts: [
                        { text: systemPrompt },
                        { text: `Student says: "${userPrompt}"` }
                    ]
                }
            ],
            generationConfig: {
                maxOutputTokens: 300,
                temperature: 0.7
            }
        };

        const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        if (!res.ok) {
            throw new Error(`Gemini API error: ${res.statusText}`);
        }

        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "I couldn't process that with Gemini right now.";

        // Also check if any food from menu was mentioned to attach interactive cards
        const attachedCards = [];
        const lower = text.toLowerCase();
        const matchedFoods = (db.foods || []).filter(f => lower.includes(f.name.toLowerCase()));
        if (matchedFoods.length === 1) {
            attachedCards.push({ type: "food", food: matchedFoods[0] });
        } else if (matchedFoods.length > 1) {
            attachedCards.push({ type: "carousel", items: matchedFoods.slice(0, 5) });
        }

        return { text, cards: attachedCards };
    }

    /* =========================================================
       WINDOW & UI INTERACTION CONTROLS
       ========================================================= */
    let isOpen = false;
    let isExpanded = false;

    function toggleWindow(open) {
        const win = document.getElementById("bitebotWindow");
        const teaser = document.getElementById("bitebotTeaser");
        const unread = document.getElementById("bitebotUnread");
        if (!win) return;

        isOpen = typeof open === "boolean" ? open : !isOpen;

        if (isOpen) {
            win.classList.add("bitebot-open");
            if (teaser) teaser.style.display = "none";
            if (unread) unread.style.display = "none";
            const input = document.getElementById("bitebotInput");
            if (input) setTimeout(() => input.focus(), 150);
            scrollBottom();
        } else {
            win.classList.remove("bitebot-open");
        }
    }

    function toggleExpand() {
        const win = document.getElementById("bitebotWindow");
        if (!win) return;
        isExpanded = !isExpanded;
        win.classList.toggle("bitebot-expanded", isExpanded);
    }

    /* =========================================================
       VOICE RECOGNITION (WEB SPEECH API)
       ========================================================= */
    let recognition = null;
    let isListening = false;

    function initSpeech() {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) {
            const micBtn = document.getElementById("bitebotMicBtn");
            if (micBtn) {
                micBtn.title = "Voice recognition not supported in this browser";
                micBtn.style.opacity = "0.5";
            }
            return;
        }

        recognition = new SpeechRec();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = "en-US";

        recognition.onstart = () => {
            isListening = true;
            const micBtn = document.getElementById("bitebotMicBtn");
            if (micBtn) micBtn.classList.add("listening");
            const input = document.getElementById("bitebotInput");
            if (input) input.placeholder = "Listening... Speak now 🎙️";
        };

        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            const input = document.getElementById("bitebotInput");
            if (input) {
                input.value = transcript;
                processUserPrompt(transcript);
                input.value = "";
            }
        };

        recognition.onerror = () => {
            stopListening();
        };

        recognition.onend = () => {
            stopListening();
        };
    }

    function toggleListening() {
        if (!recognition) {
            getHub().toast("Voice input requires microphone permissions in Chrome/Edge.");
            return;
        }
        if (isListening) {
            recognition.stop();
        } else {
            try {
                recognition.start();
            } catch (e) {
                recognition.stop();
            }
        }
    }

    function stopListening() {
        isListening = false;
        const micBtn = document.getElementById("bitebotMicBtn");
        if (micBtn) micBtn.classList.remove("listening");
        const input = document.getElementById("bitebotInput");
        if (input) input.placeholder = "Ask about food, combos, orders, wallet...";
    }

    /* =========================================================
       EVENT BINDING & SHORTCUTS
       ========================================================= */
    function setupEvents() {
        const launcherBtn = document.getElementById("bitebotLauncherBtn");
        const teaser = document.getElementById("bitebotTeaser");
        const teaserClose = document.getElementById("bitebotTeaserClose");
        const closeBtn = document.getElementById("bitebotCloseBtn");
        const expandBtn = document.getElementById("bitebotExpandBtn");
        const clearBtn = document.getElementById("bitebotClearBtn");
        const settingsBtn = document.getElementById("bitebotSettingsBtn");
        const form = document.getElementById("bitebotForm");
        const input = document.getElementById("bitebotInput");
        const micBtn = document.getElementById("bitebotMicBtn");
        const chipsBar = document.getElementById("bitebotChipsBar");

        // Launcher & Teaser
        if (launcherBtn) launcherBtn.onclick = () => toggleWindow();
        if (teaser) teaser.onclick = (e) => {
            if (e.target !== teaserClose) toggleWindow(true);
        };
        if (teaserClose) teaserClose.onclick = (e) => {
            e.stopPropagation();
            teaser.style.display = "none";
        };

        // Window controls
        if (closeBtn) closeBtn.onclick = () => toggleWindow(false);
        if (expandBtn) expandBtn.onclick = toggleExpand;
        if (clearBtn) clearBtn.onclick = () => {
            if (confirm("Clear BiteBot chat history?")) {
                sessionStorage.removeItem(STORAGE_KEY_CHAT);
                loadHistory();
            }
        };

        // Settings Panel
        if (settingsBtn) {
            settingsBtn.onclick = () => {
                const p = document.getElementById("bitebotSettingsPanel");
                if (p) p.classList.toggle("open");
                settingsBtn.classList.toggle("active");
            };
        }

        // Sound Toggle
        const soundToggle = document.getElementById("bitebotSoundToggle");
        if (soundToggle) {
            soundToggle.checked = localStorage.getItem(STORAGE_KEY_SOUND) !== "false";
            soundToggle.onchange = () => {
                localStorage.setItem(STORAGE_KEY_SOUND, soundToggle.checked);
            };
        }

        // Gemini Settings
        const engineSelect = document.getElementById("bitebotEngineSelect");
        const geminiRow = document.getElementById("bitebotGeminiRow");
        const apiKeyInput = document.getElementById("bitebotApiKeyInput");
        const saveKeyBtn = document.getElementById("bitebotSaveKeyBtn");

        if (apiKeyInput) {
            apiKeyInput.value = localStorage.getItem(STORAGE_KEY_KEY) || "";
        }

        if (engineSelect && geminiRow) {
            if (apiKeyInput && apiKeyInput.value) {
                engineSelect.value = "gemini";
                geminiRow.style.display = "flex";
            }
            engineSelect.onchange = () => {
                geminiRow.style.display = engineSelect.value === "gemini" ? "flex" : "none";
            };
        }

        if (saveKeyBtn && apiKeyInput) {
            saveKeyBtn.onclick = () => {
                localStorage.setItem(STORAGE_KEY_KEY, apiKeyInput.value.trim());
                getHub().toast("Gemini API Key saved!");
            };
        }

        // Form Submit
        if (form && input) {
            form.onsubmit = (e) => {
                e.preventDefault();
                const txt = input.value.trim();
                if (txt) {
                    processUserPrompt(txt);
                    input.value = "";
                }
            };
        }

        // Mic Button
        if (micBtn) {
            micBtn.onclick = toggleListening;
            initSpeech();
        }

        // Chips
        if (chipsBar) {
            chipsBar.addEventListener("click", (e) => {
                const chip = e.target.closest(".bitebot-chip");
                if (chip && chip.dataset.prompt) {
                    processUserPrompt(chip.dataset.prompt);
                }
            });
        }

        // Keyboard Shortcut: Ctrl + / or Cmd + / to toggle chat, Esc to close
        document.addEventListener("keydown", (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "/") {
                e.preventDefault();
                toggleWindow();
            } else if (e.key === "Escape" && isOpen) {
                toggleWindow(false);
            }
        });

        // Sidebar Nav Item Hook (if present)
        const sidebarNav = document.getElementById("aiSidebarNav");
        if (sidebarNav) {
            sidebarNav.onclick = (e) => {
                e.preventDefault();
                toggleWindow(true);
            };
        }

        // Auto-show teaser after 2.5 seconds if window not open
        setTimeout(() => {
            if (!isOpen && teaser) {
                teaser.style.display = "flex";
            }
        }, 2500);

        // Listen for BiteHub state updates
        window.addEventListener("bitehub:update", () => {
            // If window is open and user was asking about cart or orders, keep it synchronized
        });
    }

    // Initialize on DOM load or immediately if already loaded
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", injectChatbotUI);
    } else {
        injectChatbotUI();
    }

    // Expose public control API
    window.BiteBot = {
        open: () => toggleWindow(true),
        close: () => toggleWindow(false),
        toggle: () => toggleWindow(),
        ask: (prompt) => {
            toggleWindow(true);
            processUserPrompt(prompt);
        }
    };
})();
