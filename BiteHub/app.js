"use strict";

/* =========================================================
   BITEHUB — FRONTEND DEMO
   ========================================================= */

const KEY = "bitehub_demo_v3";

/* =========================================================
   DATA
   ========================================================= */

const fallbackFoods = [
    ["Plain Dosa", "Dosa", 40, "plain-dosa.jpg"],
    ["Masala Dosa", "Dosa", 50, "masala-dosa.jpg"],
    ["Cheese Dosa", "Dosa", 60, "cheese-dosa.jpg"],
    ["Ghee Roast", "Dosa", 70, "ghee-roast.jpg"],

    ["Plain Idli", "Idli", 25, "plain-idli.jpg"],
    ["Mini Idli", "Idli", 30, "mini-idli.jpg"],

    ["Medu Vada", "Vada", 25, "medu-vada.jpg"],
    ["Sambar Vada", "Vada", 30, "sambar-vada.jpg"],

    ["Onion Uttapam", "Uttapam", 45, "onion-uttapam.jpg"],
    ["Vegetable Uttapam", "Uttapam", 50, "vegetable-uttapam.jpg"],
    ["Cheese Uttapam", "Uttapam", 60, "cheese-uttapam.jpg"],

    ["Puttu & Kadala Curry", "Traditional", 40, "puttu-kadala.jpg"],
    ["Appam & Stew", "Traditional", 50, "appam-stew.jpg"],
    ["Poori Masala", "Traditional", 45, "poori-masala.jpg"],

    ["South Indian Meals", "Meals", 70, "south-indian-meals.jpg"],
    ["Lemon Rice", "Meals", 40, "lemon-rice.jpg"],
    ["Curd Rice", "Meals", 40, "curd-rice.jpg"],
    ["Tomato Rice", "Meals", 40, "tomato-rice.jpg"],

    ["Upma", "Breakfast", 30, "upma.jpg"],

    ["Tea", "Drinks", 15, "Tea.jpg"],
    ["Filter Coffee", "Drinks", 25, "filter-coffee.webp"]
].map((item, index) => ({
    id: index + 1,
    name: item[0],
    category: item[1],
    price: item[2],
    image: item[3],
    available: true,
    rating: (4.2 + (index % 5) * 0.1).toFixed(1),
    votes: 60 + index * 9
}));

const categories = [
    "Dosa",
    "Idli",
    "Vada",
    "Uttapam",
    "Traditional",
    "Meals",
    "Breakfast",
    "Drinks"
];

const icons = {
    Dosa: "🥞",
    Idli: "⚪",
    Vada: "🍩",
    Uttapam: "🫓",
    Traditional: "🥥",
    Meals: "🍛",
    Breakfast: "🥣",
    Drinks: "☕"
};

const defaultDB = {
    user: null,
    users: [
        { id: 1, name: "System Admin", email: "admin@bitehub.local", password: "admin123", role: "admin" },
        { id: 2, name: "Demo Faculty", email: "faculty@bitehub.local", password: "faculty123", role: "faculty" },
        { id: 3, name: "Demo Student", email: "student@bitehub.local", password: "student123", role: "student" }
    ],
    wallet: 350,

    foods: fallbackFoods,

    cart: [],
    orders: [],
    preOrders: [],

    transactions: [
        {
            id: 1,
            type: "credit",
            amount: 350,
            note: "Demo wallet balance",
            date: "Today"
        }
    ],

    favorites: [],
    timetable: [],
    groups: [],

    settings: {
        notify: true,
        dark: true,
        saveNotes: false
    },

    canteen: {
        name: "College Canteen",
        open: true
    },

    special: {
        foodId: 2,
        enabled: true
    }
};

/* =========================================================
   APPLICATION STATE
   ========================================================= */

let db = loadDB();

const state = {
    page: getCurrentPage(),
    filter: "all",
    search: ""
};

let registering = false;
let searchDebounceTimer = null;
let lastRenderAt = 0;

/* =========================================================
   INITIALIZATION
   ========================================================= */

document.addEventListener("DOMContentLoaded", init);

function init() {
    applyTheme();
    bindGlobalEvents();
    render();
}

/* =========================================================
   STORAGE
   ========================================================= */

function loadDB() {
    try {
        const stored = localStorage.getItem(KEY);

        if (!stored) {
            return structuredClone(defaultDB);
        }

        const parsed = JSON.parse(stored);
        const merged = merge(defaultDB, parsed);
        // One-time upgrade: enable the complete dark theme for existing installs.
        if (!merged.settings.themeInitialized) {
            merged.settings.dark = true;
            merged.settings.themeInitialized = true;
            localStorage.setItem(KEY, JSON.stringify(merged));
        }
        if (!merged.users) merged.users = structuredClone(defaultDB.users);
        else {
            // ensure defaults exist
            defaultDB.users.forEach(def => {
                if (!merged.users.find(u => u.email === def.email)) merged.users.push(def);
            });
        }
        return merged;
    } catch (error) {
        console.warn("Unable to load saved data:", error);
        return structuredClone(defaultDB);
    }
}

function merge(base, data) {
    const result = structuredClone(base);

    Object.keys(data || {}).forEach((key) => {
        result[key] = data[key];
    });

    return result;
}

function persist() {
    localStorage.setItem(KEY, JSON.stringify(db));
    try {
        window.dispatchEvent(new CustomEvent("bitehub:update", { detail: { db } }));
    } catch (e) {
        /* ignore */
    }
}

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function getCurrentPage() {
    return location.hash.slice(1) || "home";
}

function money(value) {
    return `₹${Number(value || 0).toFixed(0)}`;
}

function esc(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        (char) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]
    );
}

function img(food) {
    return `images/${food?.image || "upma.jpg"}`;
}

function count() {
    return db.cart.reduce(
        (sum, item) => sum + Number(item.qty || 0),
        0
    );
}

function total() {
    return db.cart.reduce(
        (sum, item) => sum + Number(item.price || 0) * Number(item.qty || 0),
        0
    );
}

function nextId(array) {
    if (!Array.isArray(array) || !array.length) {
        return 1;
    }

    return (
        Math.max(
            ...array.map((item) => Number(item.id) || 0)
        ) + 1
    );
}

function getElement(selector) {
    return document.querySelector(selector);
}

function getAll(selector) {
    return [...document.querySelectorAll(selector)];
}

/* =========================================================
   UI HELPERS
   ========================================================= */

function toast(message) {
    const toastElement = getElement("#toast");

    if (!toastElement) {
        return;
    }

    toastElement.textContent = message;
    toastElement.style.display = "block";

    clearTimeout(window._toast);

    window._toast = setTimeout(() => {
        toastElement.style.display = "none";
    }, 1800);
}

function setPage(page) {
    state.page = page;

    if (location.hash.slice(1) !== page) {
        location.hash = page;
    }

    render();

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

function applyTheme() {
    document.body.classList.toggle(
        "dark-theme",
        Boolean(db.settings?.dark)
    );
}

/* =========================================================
   HEADER / NAVIGATION
   ========================================================= */

function updateChrome() {
    const walletBalance = getElement("#walletBalance");
    const cartCount = getElement("#cartCount");
    const sideCartCount = getElement("#sideCartCount");
    const topName = getElement("#topName");
    const canteenName = getElement("#canteenName");
    const canteenState = getElement("#canteenState");
    const canteenDot = getElement("#canteenDot");
    const loginNav = getElement("#loginNav span");

    if (walletBalance) {
        walletBalance.textContent = money(db.wallet);
    }

    if (cartCount) {
        cartCount.textContent = count();
    }

    if (sideCartCount) {
        sideCartCount.textContent = count();
    }

    if (topName) {
        topName.textContent = db.user ? `${db.user.name} (${db.user.role})` : "Guest";
    }

    if (canteenName) {
        canteenName.textContent =
            db.canteen?.name || "College Canteen";
    }

    if (canteenState) {
        canteenState.textContent =
            db.canteen?.open ? " Open" : " Closed";
    }

    if (canteenDot) {
        canteenDot.className =
            db.canteen?.open
                ? "open-dot"
                : "closed-dot";
    }

    if (loginNav) {
        loginNav.textContent = db.user
            ? "Logout"
            : "Login";
    }

    getAll("[data-page]").forEach((element) => {
        element.classList.toggle(
            "active",
            element.dataset.page === state.page
        );
    });

    // Role based navigation
    const nav = getElement("#nav");
    if (nav) {
        // Hide/show elements based on role
        getAll("#nav a[data-page]").forEach((a) => {
            const page = a.dataset.page;
            if (!db.user) {
                // Not logged in - allow home, menu, login only? but home/menu visible to all
                if (page === "cart" || page === "orders" || page === "wallet" || page === "group" || page === "timetable" || page === "favorites" || page === "profile" || page === "settings") {
                    a.style.display = "none";
                } else {
                    a.style.display = "flex";
                }
                return;
            }
            if (db.user.role === "student") {
                // Students can access student fields only
                if (page === "cart" || page === "orders" || page === "wallet" || page === "group" || page === "timetable" || page === "favorites" || page === "profile" || page === "home" || page === "menu" || page === "settings") {
                    a.style.display = "flex";
                } else {
                    a.style.display = "none";
                }
            } else if (db.user.role === "faculty") {
                // Faculty similar to student
                if (page === "cart" || page === "orders" || page === "wallet" || page === "group" || page === "timetable" || page === "favorites" || page === "profile" || page === "home" || page === "menu" || page === "settings") {
                    a.style.display = "flex";
                } else {
                    a.style.display = "none";
                }
            } else if (db.user.role === "admin") {
                // Admin can access all
                a.style.display = "flex";
            }
        });
    }
}

/* =========================================================
   PAGE RENDERING
   ========================================================= */

function render() {
    // Avoid overlapping expensive DOM rebuilds during rapid input/navigation.
    const now = Date.now();
    if (now - lastRenderAt < 35) {
        clearTimeout(window.__bitehubRenderTimer);
        window.__bitehubRenderTimer = setTimeout(renderNow, 40);
        return;
    }
    lastRenderAt = now;
    renderNow();
}

function renderNow() {
    updateChrome();

    const app = getElement("#app");

    if (!app) {
        console.error(
            'BiteHub: missing <div id="app"></div>'
        );
        return;
    }

    const pages = {
        home: homePage,
        menu: menuPage,
        cart: cartPage,
        orders: ordersPage,
        wallet: walletPage,
        group: groupPage,
        timetable: timetablePage,
        favorites: favoritesPage,
        profile: profilePage,
        settings: settingsPage,
        login: loginPage
    };

    const pageRenderer =
        pages[state.page] || homePage;

    app.innerHTML = pageRenderer();

    updateChrome();
    bindPageEvents();
}

/* =========================================================
   COMMON PAGE SHELL
   ========================================================= */

function shell(title, subtitle, body, actions = "") {
    return `
        <div class="heading">
            <div>
                <p class="eyebrow">BITEHUB</p>
                <h1>${title}</h1>
                <p>${subtitle}</p>
            </div>

            ${actions}
        </div>

        ${body}
    `;
}

/* =========================================================
   HOME
   ========================================================= */

function homePage() {
    const popular = db.foods
        .filter((food) => food.available)
        .slice(0, 4);

    return `
        <section class="hero">
            <div>
                <p class="eyebrow">COLLEGE CANTEEN</p>

                <h1>
                    Good food.<br>
                    <b>Less waiting.</b>
                </h1>

                <p>
                    Order ahead, pick up between classes,
                    and skip the queue.
                </p>

                <button
                    class="hero-btn"
                    data-page="menu"
                >
                    Explore Menu →
                </button>
            </div>

            <div class="hero-food">
                ${specialHero()}
            </div>
        </section>

        <div class="quick-grid">
            ${[
                [
                    "💰",
                    "Student Budget",
                    "Find food within your daily limit.",
                    "wallet"
                ],
                [
                    "⏰",
                    "Smart Timetable",
                    "Use your free periods for pickup.",
                    "timetable"
                ],
                [
                    "👥",
                    "Group Order",
                    "Order together with friends.",
                    "group"
                ],
                [
                    "🪙",
                    "Student Wallet",
                    "Recharge once, pay quickly.",
                    "wallet"
                ]
            ]
                .map(
                    ([icon, title, text, page]) => `
                        <button
                            class="quick"
                            data-page="${page}"
                        >
                            <span>${icon}</span>
                            <b>${title}</b>
                            <p>${text}</p>
                            <small>Open →</small>
                        </button>
                    `
                )
                .join("")}
        </div>

        <div class="section-title">
            <div>
                <p class="eyebrow">
                    FRESH FROM THE COUNTER
                </p>
                <h2>Popular today</h2>
            </div>

            <button
                data-page="menu"
                class="text-btn"
            >
                View all →
            </button>
        </div>

        <div class="food-grid home-grid">
            ${popular.map(card).join("")}
        </div>
    `;
}

function specialHero() {
    const special = db.special || {
        foodId: 2,
        enabled: true
    };

    const food = db.foods.find(
        (item) => item.id === Number(special.foodId)
    );

    if (!special.enabled || !food) {
        return `
            <div class="special-empty">
                <span>🍽️</span>
                <b>Today's Special</b>
                <strong>
                    Check back for today's special
                </strong>
            </div>
        `;
    }

    return `
        <img
            class="special-img"
            src="${img(food)}"
            alt="${esc(food.name)} — Today's Special"
        >

        <b>Today's Special</b>

        <strong>
            ${esc(food.name)} · ${money(food.price)}
        </strong>
    `;
}

/* =========================================================
   MENU
   ========================================================= */

function menuPage() {
    let list = db.foods.filter(
        (food) => food.available
    );

    if (state.filter !== "all") {
        list = list.filter(
            (food) => food.category === state.filter
        );
    }

    if (state.search) {
        list = list.filter((food) =>
            `${food.name} ${food.category}`
                .toLowerCase()
                .includes(state.search)
        );
    }

    return shell(
        "Food Menu",
        "Delicious South Indian cuisine from our canteen.",
        `
            <div class="menu-tools">
                <div class="categories">
                    <button
                        class="cat ${
                            state.filter === "all"
                                ? "selected"
                                : ""
                        }"
                        data-filter="all"
                    >
                        ▦ All
                    </button>

                    ${categories
                        .map(
                            (category) => `
                                <button
                                    class="cat ${
                                        state.filter === category
                                            ? "selected"
                                            : ""
                                    }"
                                    data-filter="${category}"
                                >
                                    ${icons[category]}
                                    ${category}
                                </button>
                            `
                        )
                        .join("")}
                </div>

                <button
                    class="secondary"
                    id="clearSearch"
                >
                    Clear Search
                </button>
            </div>

            <div class="food-grid">
                ${
                    list.length
                        ? list.map(card).join("")
                        : `
                            <div class="empty full">
                                <div>🔎</div>
                                <h2>No food found</h2>
                                <p>
                                    Try another food name
                                    or category.
                                </p>
                            </div>
                        `
                }
            </div>
        `
    );
}

/* =========================================================
   FOOD CARD
   ========================================================= */

function card(food) {
    const cartItem = db.cart.find(
        (item) => item.id === food.id
    );

    const favorite = db.favorites.includes(food.id);

    return `
        <article class="food-card">

            <div class="food-img">
                <img
                    src="${img(food)}"
                    alt="${esc(food.name)}"
                >

                <button
                    class="fav ${favorite ? "on" : ""}"
                    data-fav="${food.id}"
                    aria-label="Favourite ${esc(food.name)}"
                >
                    ♥
                </button>
            </div>

            <div class="food-body">
                <h3>${esc(food.name)}</h3>

                <div class="rating">
                    ★ ${food.rating || "4.5"}
                    <span>
                        (${food.votes || 60})
                    </span>
                </div>

                <div class="price-row">
                    <b>${money(food.price)}</b>

                    ${
                        cartItem
                            ? `
                                <div class="qty">
                                    <button
                                        data-minus="${food.id}"
                                    >
                                        −
                                    </button>

                                    <span>
                                        ${cartItem.qty}
                                    </span>

                                    <button
                                        data-plus="${food.id}"
                                    >
                                        +
                                    </button>
                                </div>
                            `
                            : `
                                <button
                                    class="add"
                                    data-add="${food.id}"
                                >
                                    Add
                                </button>
                            `
                    }
                </div>
            </div>
        </article>
    `;
}

/* =========================================================
   CART
   ========================================================= */

function cartPage() {
    return shell(
        "Your Cart",
        db.cart.length
            ? `${count()} item(s) ready for checkout.`
            : "Add something tasty from the menu.",
        `
            <div class="cart-layout">

                <div class="cart-list">
                    ${
                        db.cart.length
                            ? db.cart
                                  .map(
                                      (item) => `
                                        <div class="cart-row">

                                            <img
                                                src="${img(item)}"
                                                alt="${esc(item.name)}"
                                            >

                                            <div>
                                                <h3>
                                                    ${esc(item.name)}
                                                </h3>

                                                <p>
                                                    ${money(item.price)}
                                                    each
                                                </p>

                                                <div class="qty">
                                                    <button
                                                        data-minus="${item.id}"
                                                    >
                                                        −
                                                    </button>

                                                    <span>
                                                        ${item.qty}
                                                    </span>

                                                    <button
                                                        data-plus="${item.id}"
                                                    >
                                                        +
                                                    </button>
                                                </div>
                                            </div>

                                            <div class="cart-right">
                                                <b>
                                                    ${money(
                                                        item.price *
                                                            item.qty
                                                    )}
                                                </b>

                                                <button
                                                    class="remove"
                                                    data-remove="${item.id}"
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        </div>
                                    `
                                  )
                                  .join("")
                            : `
                                <div class="empty">
                                    <div>🛒</div>
                                    <h2>Your cart is empty</h2>
                                    <p>
                                        Browse the menu and add
                                        your favourite food.
                                    </p>

                                    <button
                                        class="hero-btn"
                                        data-page="menu"
                                    >
                                        Browse Menu
                                    </button>
                                </div>
                            `
                    }
                </div>

                <aside class="checkout">
                    <h2>Checkout</h2>

                    <div class="summary">
                        <span>Items</span>
                        <b>${count()}</b>

                        <span>Subtotal</span>
                        <b>${money(total())}</b>

                        <span>Wallet</span>
                        <b>${money(db.wallet)}</b>
                    </div>

                    <label>
                        Pickup Time

                        <select id="pickup">
                            <option>
                                Next Free Period
                            </option>
                            <option>12:30 PM</option>
                            <option>1:15 PM</option>
                            <option>2:00 PM</option>
                        </select>
                    </label>

                    <label>
                        Order Note

                        <textarea
                            id="orderNote"
                            placeholder="Any special instructions..."
                        >${
                            db.settings.saveNotes
                                ? esc(
                                      localStorage.getItem(
                                          "bitehubLastNote"
                                      ) || ""
                                  )
                                : ""
                        }</textarea>
                    </label>

                    <button
                        class="place"
                        id="placeOrder"
                    >
                        Place Order
                        <span>${money(total())}</span>
                    </button>
                </aside>
            </div>
        `
    );
}

/* =========================================================
   ORDERS
   ========================================================= */

function ordersPage() {
    if (!db.orders.length) {
        return shell(
            "My Orders",
            "Track every BiteHub order.",
            `
                <div class="empty">
                    <div>📦</div>
                    <h2>No orders yet</h2>

                    <button
                        class="hero-btn"
                        data-page="menu"
                    >
                        Start Ordering
                    </button>
                </div>
            `
        );
    }

    return shell(
        "My Orders",
        "Track every BiteHub order.",
        `
            <div class="orders">
                ${db.orders
                    .map(
                        (order) => `
                            <article class="order-card">

                                <div class="order-head">
                                    <b>
                                        #BH${String(order.id).padStart(
                                            4,
                                            "0"
                                        )}
                                    </b>

                                    <span class="status">
                                        ${esc(order.status)}
                                    </span>
                                </div>

                                <p>
                                    ${esc(order.created_at)}
                                </p>

                                <div class="order-items">
                                    ${order.items
                                        .map(
                                            (item) => `
                                                <span>
                                                    ${esc(item.name)}
                                                    × ${item.quantity}
                                                </span>
                                            `
                                        )
                                        .join("")}
                                </div>

                                <div class="order-foot">
                                    <b>
                                        ${money(order.total)}
                                    </b>

                                    <small>
                                        Pickup:
                                        ${esc(order.pickup_time)}
                                    </small>
                                </div>

                                <div class="steps">
                                    ${[
                                        "Pending",
                                        "Accepted",
                                        "Preparing",
                                        "Ready for Pickup",
                                        "Completed"
                                    ]
                                        .map(
                                            (step) => `
                                                <span
                                                    class="${stepClass(
                                                        order.status,
                                                        step
                                                    )}"
                                                >
                                                    ${step}
                                                </span>
                                            `
                                        )
                                        .join("")}
                                </div>

                                <div class="order-actions">

                                    <button
                                        class="secondary"
                                        data-repeat="${order.id}"
                                    >
                                        Order Again
                                    </button>

                                    <button
                                        class="secondary danger"
                                        data-cancel="${order.id}"
                                        ${
                                            [
                                                "Completed",
                                                "Cancelled"
                                            ].includes(
                                                order.status
                                            )
                                                ? "disabled"
                                                : ""
                                        }
                                    >
                                        Cancel
                                    </button>

                                </div>
                            </article>
                        `
                    )
                    .join("")}
            </div>
        `
    );
}

function stepClass(current, step) {
    const steps = [
        "Pending",
        "Accepted",
        "Preparing",
        "Ready for Pickup",
        "Completed"
    ];

    if (current === "Cancelled") {
        return "";
    }

    return steps.indexOf(current) >=
        steps.indexOf(step)
        ? "done"
        : "";
}

/* =========================================================
   WALLET
   ========================================================= */

function walletPage() {
    const transactions = db.transactions
        .slice()
        .reverse()
        .slice(0, 10);

    return shell(
        "Student Wallet",
        "One balance for multiple canteen orders.",
        `
            <div class="wallet-layout">

                <div class="wallet-hero">
                    <span>Available Balance</span>

                    <strong>
                        ${money(db.wallet)}
                    </strong>

                    <button id="recharge">
                        ＋ Add Money
                    </button>
                </div>

                <div class="panel">
                    <h2>How Wallet Works</h2>

                    <p>
                        Recharge once and use the balance
                        for quick pickup orders.
                    </p>

                    <div class="feature-list">
                        <div>✓ No cash queue</div>
                        <div>✓ Instant order deduction</div>
                        <div>✓ Transaction history</div>
                    </div>
                </div>

            </div>

            <div class="section-title">
                <h2>Recent Transactions</h2>
            </div>

            <div class="transactions">
                ${
                    transactions.length
                        ? transactions
                              .map(
                                  (transaction) => `
                                    <div class="transaction">

                                        <span>
                                            ${
                                                transaction.type ===
                                                "credit"
                                                    ? "＋"
                                                    : "−"
                                            }

                                            ${esc(
                                                transaction.note
                                            )}
                                        </span>

                                        <b
                                            class="${
                                                transaction.type ===
                                                "debit"
                                                    ? "debit"
                                                    : "credit"
                                            }"
                                        >
                                            ${
                                                transaction.type ===
                                                "debit"
                                                    ? "−"
                                                    : "+"
                                            }${money(
                                                transaction.amount
                                            )}
                                        </b>

                                    </div>
                                `
                              )
                              .join("")
                        : `
                            <div class="empty">
                                No transactions.
                            </div>
                        `
                }
            </div>
        `
    );
}

/* =========================================================
   GROUP ORDERS
   ========================================================= */

function groupPage() {
    const activeGroup = db.groups[0];

    return shell(
        "Group Orders",
        "Create a code and let friends join the same group.",
        `
            <div class="group-layout">

                <div class="panel center">

                    <div class="big-icon">👥</div>

                    <h2>Create a Group Order</h2>

                    <p>
                        Share a short code with your friends.
                    </p>

                    <button
                        class="hero-btn"
                        id="createGroup"
                    >
                        Create Group
                    </button>

                    <div id="groupCode">
                        ${
                            activeGroup
                                ? `
                                    <div class="code">
                                        Active code

                                        <strong>
                                            ${esc(
                                                activeGroup.code
                                            )}
                                        </strong>

                                        <small>
                                            ${activeGroup.members}
                                            member(s)
                                        </small>
                                    </div>
                                `
                                : ""
                        }
                    </div>
                </div>

                <div class="panel">

                    <h2>Join a Group</h2>

                    <p>
                        Enter the code shared by your friend.
                    </p>

                    <form id="joinGroup">

                        <input
                            id="joinCode"
                            maxlength="8"
                            placeholder="Example: A1B2C3"
                            required
                        >

                        <button class="place">
                            Join Group
                        </button>

                    </form>

                    <div id="joinResult"></div>

                </div>
            </div>
        `
    );
}

/* =========================================================
   TIMETABLE
   ========================================================= */

function timetablePage() {
    return shell(
        "Class Timetable",
        "Save your classes locally and use them for pickup planning.",
        `
            <div class="two-col">

                <div class="panel">

                    <h2>Your Classes</h2>

                    <div id="timeRows">
                        ${
                            db.timetable.length
                                ? db.timetable
                                      .map(
                                          (item) => `
                                            <div class="time-row">

                                                <b>
                                                    ${esc(item.day)}
                                                </b>

                                                <span>
                                                    ${esc(
                                                        item.start_time
                                                    )}
                                                    –
                                                    ${esc(
                                                        item.end_time
                                                    )}
                                                </span>

                                                <strong>
                                                    ${esc(
                                                        item.subject
                                                    )}
                                                </strong>

                                                <button
                                                    data-delete-time="${item.id}"
                                                >
                                                    ×
                                                </button>

                                            </div>
                                        `
                                      )
                                      .join("")
                                : `
                                    <div class="empty">
                                        No classes added.
                                    </div>
                                `
                        }
                    </div>
                </div>

                <div class="panel">

                    <h2>Add Class</h2>

                    <form id="timeForm">

                        <label>
                            Day

                            <select id="day">
                                ${[
                                    "Monday",
                                    "Tuesday",
                                    "Wednesday",
                                    "Thursday",
                                    "Friday",
                                    "Saturday"
                                ]
                                    .map(
                                        (day) =>
                                            `<option>${day}</option>`
                                    )
                                    .join("")}
                            </select>
                        </label>

                        <label>
                            Start
                            <input
                                id="start"
                                type="time"
                                required
                            >
                        </label>

                        <label>
                            End
                            <input
                                id="end"
                                type="time"
                                required
                            >
                        </label>

                        <label>
                            Subject
                            <input
                                id="subject"
                                required
                                placeholder="Data Structures"
                            >
                        </label>

                        <button class="place">
                            Add Class
                        </button>

                    </form>

                    <div class="suggest">
                        ⏰ <b>Smart pickup</b><br>
                        Free periods can be used as pickup
                        suggestions in this prototype.
                    </div>

                </div>

            </div>
        `
    );
}

/* =========================================================
   FAVORITES
   ========================================================= */

function favoritesPage() {
    const favorites = db.foods.filter((food) =>
        db.favorites.includes(food.id)
    );

    return shell(
        "Favourites",
        "Your saved canteen favourites.",
        `
            <div class="food-grid">
                ${
                    favorites.length
                        ? favorites.map(card).join("")
                        : `
                            <div class="empty full">
                                <div>♡</div>
                                <h2>No favourites yet</h2>
                                <p>
                                    Tap the heart on any food item.
                                </p>

                                <button
                                    class="hero-btn"
                                    data-page="menu"
                                >
                                    Browse Menu
                                </button>
                            </div>
                        `
                }
            </div>
        `
    );
}

/* =========================================================
   PROFILE
   ========================================================= */

function profilePage() {
    return shell(
        "My Profile",
        "Manage your local demo account.",
        `
            <div class="profile-panel panel">

                <div class="avatar large">
                    👤
                </div>

                <h2>
                    ${esc(
                        db.user?.name ||
                            "Guest Student"
                    )}
                </h2>

                <p>
                    ${esc(
                        db.user?.email ||
                            "No account — browse in demo mode"
                    )}
                </p>

                <div class="profile-stats">

                    <div>
                        <span>Orders</span>
                        <b>${db.orders.length}</b>
                    </div>

                    <div>
                        <span>Wallet</span>
                        <b>${money(db.wallet)}</b>
                    </div>

                    <div>
                        <span>Favourites</span>
                        <b>${db.favorites.length}</b>
                    </div>

                </div>

                ${
                    db.user
                        ? `
                            <button
                                class="secondary"
                                id="logout"
                            >
                                Logout
                            </button>
                        `
                        : `
                            <button
                                class="hero-btn"
                                data-page="login"
                            >
                                Create / Login
                            </button>
                        `
                }

            </div>
        `
    );
}

/* =========================================================
   SETTINGS
   ========================================================= */

function settingsPage() {
    return shell(
        "Settings",
        "Control your BiteHub preferences.",
        `
            <div class="panel settings">

                <div class="setting">
                    <div>
                        <b>🔔 Order notifications</b>
                        <p>
                            Show demo notifications after
                            order actions.
                        </p>
                    </div>

                    <label class="switch">
                        <input
                            id="notify"
                            type="checkbox"
                            ${
                                db.settings.notify
                                    ? "checked"
                                    : ""
                            }
                        >
                        <span></span>
                    </label>
                </div>

                <div class="setting">
                    <div>
                        <b>🌙 Dark mode</b>
                        <p>
                            Switch the prototype to a darker
                            interface.
                        </p>
                    </div>

                    <label class="switch">
                        <input
                            id="dark"
                            type="checkbox"
                            ${
                                db.settings.dark
                                    ? "checked"
                                    : ""
                            }
                        >
                        <span></span>
                    </label>
                </div>

                <div class="setting">
                    <div>
                        <b>🧾 Save order notes</b>
                        <p>
                            Keep the last pickup note on
                            this device.
                        </p>
                    </div>

                    <label class="switch">
                        <input
                            id="saveNotes"
                            type="checkbox"
                            ${
                                db.settings.saveNotes
                                    ? "checked"
                                    : ""
                            }
                        >
                        <span></span>
                    </label>
                </div>

                <button
                    class="secondary"
                    id="resetDemo"
                >
                    Reset All Demo Data
                </button>

            </div>
        `
    );
}

/* =========================================================
   LOGIN
   ========================================================= */

function loginPage() {
    return `
        <div class="auth">

            <div class="auth-card">

                <div class="auth-logo">
                    🍛
                    <b>
                        Bite<span>Hub</span>
                    </b>
                </div>

                <h1 id="authTitle">
                    Welcome back
                </h1>

                <p id="authSub">
                    Sign in to access your account.
                </p>

                <form id="authForm">

                    <div
                        id="nameField"
                        style="display:none"
                    >
                        <label>Name</label>

                        <input
                            id="authName"
                            placeholder="Your full name"
                        >
                    </div>

                    <label>Email</label>

                    <input
                        id="authEmail"
                        type="email"
                        placeholder="Enter your email"
                        required
                    >

                    <label>Password</label>

                    <input
                        id="authPassword"
                        type="password"
                        placeholder="Enter your password"
                        required
                    >

                    <button class="place">
                        Login
                    </button>

                </form>

                <button
                    class="link-btn"
                    id="authToggle"
                >
                    Create an account
                </button>

            </div>
        </div>
    `;
}

/* =========================================================
   EVENT BINDING
   ========================================================= */

function bindGlobalEvents() {
    window.addEventListener(
        "hashchange",
        handleHashChange
    );

    const searchInput = getElement("#searchInput");

    if (searchInput) {
        searchInput.addEventListener(
            "input",
            handleSearch
        );
    }
}

function bindPageEvents() {
    /* Navigation */
    getAll("[data-page]").forEach((element) => {
        element.addEventListener("click", () => {
            if (
                element.id === "loginNav" &&
                db.user
            ) {
                logout();
                return;
            }

            setPage(element.dataset.page);
        });
    });

    /* Filters */
    getAll("[data-filter]").forEach((element) => {
        element.addEventListener("click", () => {
            state.filter = element.dataset.filter;
            render();
        });
    });

    /* Food */
    getAll("[data-add]").forEach((element) => {
        element.addEventListener("click", () => {
            add(Number(element.dataset.add));
        });
    });

    getAll("[data-plus]").forEach((element) => {
        element.addEventListener("click", () => {
            change(
                Number(element.dataset.plus),
                1
            );
        });
    });

    getAll("[data-minus]").forEach((element) => {
        element.addEventListener("click", () => {
            change(
                Number(element.dataset.minus),
                -1
            );
        });
    });

    getAll("[data-remove]").forEach((element) => {
        element.addEventListener("click", () => {
            remove(Number(element.dataset.remove));
        });
    });

    getAll("[data-fav]").forEach((element) => {
        element.addEventListener("click", () => {
            favorite(Number(element.dataset.fav));
        });
    });

    /* Orders */
    getAll("[data-repeat]").forEach((element) => {
        element.addEventListener("click", () => {
            repeatOrder(
                Number(element.dataset.repeat)
            );
        });
    });

    getAll("[data-cancel]").forEach((element) => {
        element.addEventListener("click", () => {
            cancelOrder(
                Number(element.dataset.cancel)
            );
        });
    });

    /* Timetable */
    getAll("[data-delete-time]").forEach(
        (element) => {
            element.addEventListener("click", () => {
                deleteTime(
                    Number(
                        element.dataset.deleteTime
                    )
                );
            });
        }
    );

    /* Cart */
    const placeOrder = getElement("#placeOrder");

    if (placeOrder) {
        placeOrder.addEventListener(
            "click",
            checkout
        );
    }

    /* Wallet */
    const rechargeButton =
        getElement("#recharge");

    if (rechargeButton) {
        rechargeButton.addEventListener(
            "click",
            recharge
        );
    }

    /* Group */
    const createGroupButton =
        getElement("#createGroup");

    if (createGroupButton) {
        createGroupButton.addEventListener(
            "click",
            createGroup
        );
    }

    const joinGroupForm =
        getElement("#joinGroup");

    if (joinGroupForm) {
        joinGroupForm.addEventListener(
            "submit",
            joinGroup
        );
    }

    /* Timetable form */
    const timetableForm =
        getElement("#timeForm");

    if (timetableForm) {
        timetableForm.addEventListener(
            "submit",
            addTime
        );
    }

    /* Profile */
    const logoutButton =
        getElement("#logout");

    if (logoutButton) {
        logoutButton.addEventListener(
            "click",
            logout
        );
    }

    /* Authentication */
    const authForm =
        getElement("#authForm");

    if (authForm) {
        authForm.addEventListener(
            "submit",
            submitAuth
        );
    }

    const authToggle =
        getElement("#authToggle");

    if (authToggle) {
        authToggle.addEventListener(
            "click",
            toggleAuth
        );
    }

    /* Search */
    const clearSearch =
        getElement("#clearSearch");

    if (clearSearch) {
        clearSearch.addEventListener(
            "click",
            clearSearchInput
        );
    }

    /* Settings */
    const notify =
        getElement("#notify");

    if (notify) {
        notify.addEventListener(
            "change",
            () => {
                db.settings.notify =
                    notify.checked;

                persist();
            }
        );
    }

    const dark =
        getElement("#dark");

    if (dark) {
        dark.addEventListener(
            "change",
            () => {
                db.settings.dark =
                    dark.checked;

                persist();
                applyTheme();
            }
        );
    }

    const saveNotes =
        getElement("#saveNotes");

    if (saveNotes) {
        saveNotes.addEventListener(
            "change",
            () => {
                db.settings.saveNotes =
                    saveNotes.checked;

                persist();
            }
        );
    }

    const resetDemo =
        getElement("#resetDemo");

    if (resetDemo) {
        resetDemo.addEventListener(
            "click",
            resetDemoData
        );
    }

    /* Optional budget button */
    const budgetButton =
        getElement("#budgetOpen");

    if (budgetButton) {
        budgetButton.addEventListener(
            "click",
            openBudget
        );
    }
}

/* =========================================================
   SEARCH
   ========================================================= */

function handleSearch(event) {
    const value = event.target.value.toLowerCase().trim();
    state.search = value;
    state.page = "menu";

    if (location.hash !== "#menu") {
        location.hash = "menu";
    }

    // Debounce DOM rendering so fast typing does not repeatedly rebuild the menu.
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
        render();
        const input = getElement("#searchInput");
        if (input && input.value !== event.target.value) input.value = event.target.value;
    }, 140);
}

function clearSearchInput() {
    state.search = "";

    const searchInput =
        getElement("#searchInput");

    if (searchInput) {
        searchInput.value = "";
    }

    render();
}

/* =========================================================
   HASH ROUTING
   ========================================================= */

function handleHashChange() {
    state.page = getCurrentPage();
    render();
}

/* =========================================================
   CART ACTIONS
   ========================================================= */

function add(id) {
    if (!db.canteen.open) {
        toast("Canteen is closed");
        return;
    }

    const food = db.foods.find(
        (item) => item.id === id
    );

    if (!food) {
        return;
    }

    const existing =
        db.cart.find(
            (item) => item.id === id
        );

    if (existing) {
        existing.qty += 1;
    } else {
        db.cart.push({
            ...food,
            qty: 1
        });
    }

    persist();
    render();

    toast(`${food.name} added`);
}

function change(id, difference) {
    const item = db.cart.find(
        (cartItem) => cartItem.id === id
    );

    if (!item) {
        return;
    }

    item.qty += difference;

    if (item.qty <= 0) {
        db.cart = db.cart.filter(
            (cartItem) => cartItem.id !== id
        );
    }

    persist();
    render();
}

function remove(id) {
    db.cart = db.cart.filter(
        (item) => item.id !== id
    );

    persist();
    render();

    toast("Item removed");
}

function favorite(id) {
    if (db.favorites.includes(id)) {
        db.favorites =
            db.favorites.filter(
                (favoriteId) => favoriteId !== id
            );
    } else {
        db.favorites.push(id);
    }

    persist();
    render();

    toast("Favourites updated");
}

/* =========================================================
   CHECKOUT
   ========================================================= */

function checkout() {
    if (!db.cart.length) {
        toast("Your cart is empty");
        return;
    }

    if (!db.user) {
        toast("Please login to place order");
        setPage("login");
        return;
    }

    if (db.user.role !== "student") {
        toast("Only students can place orders");
        return;
    }

    const orderTotal = total();

    if (db.wallet < orderTotal) {
        toast("Insufficient wallet balance");
        setPage("wallet");
        return;
    }

    const note =
        getElement("#orderNote")?.value || "";

    if (db.settings.saveNotes) {
        localStorage.setItem(
            "bitehubLastNote",
            note
        );
    }

    const order = {
        id: nextId(db.orders),
        status: "Pending",
        created_at:
            new Date().toLocaleString(),

        items: db.cart.map((item) => ({
            id: item.id,
            name: item.name,
            quantity: item.qty,
            price: item.price
        })),

        total: orderTotal,

        pickup_time:
            getElement("#pickup")?.value ||
            "Next Free Period",

        note
    };

    db.wallet -= orderTotal;

    db.orders.unshift(order);

    db.transactions.push({
        id: nextId(db.transactions),
        type: "debit",
        amount: orderTotal,
        note: `Order #BH${String(
            order.id
        ).padStart(4, "0")}`,
        date: new Date().toLocaleString()
    });

    db.cart = [];

    persist();

    toast("Order placed successfully");

    setPage("orders");
}

/* =========================================================
   WALLET
   ========================================================= */

function recharge() {
    const amount =
        prompt(
            "Enter recharge amount (₹1–₹10,000):",
            "200"
        );

    const value = Number(amount);

    if (
        !Number.isFinite(value) ||
        value <= 0 ||
        value > 10000
    ) {
        toast("Enter a valid amount");
        return;
    }

    const rechargeAmount =
        Math.round(value);

    db.wallet += rechargeAmount;

    db.transactions.push({
        id: nextId(db.transactions),
        type: "credit",
        amount: rechargeAmount,
        note: "Wallet recharge",
        date: new Date().toLocaleString()
    });

    persist();
    render();

    toast("Wallet recharged");
}

/* =========================================================
   GROUP ORDERS
   ========================================================= */

function createGroup() {
    const code = Math.random()
        .toString(36)
        .slice(2, 8)
        .toUpperCase();

    db.groups.unshift({
        id: nextId(db.groups),
        code,
        members: 1
    });

    persist();
    render();

    toast("Group created");
}

function joinGroup(event) {
    event.preventDefault();

    const input =
        getElement("#joinCode");

    const output =
        getElement("#joinResult");

    if (!input || !output) {
        return;
    }

    const code =
        input.value
            .trim()
            .toUpperCase();

    const group =
        db.groups.find(
            (item) => item.code === code
        );

    if (group) {
        group.members += 1;

        output.innerHTML = `
            <div class="success">
                Joined group ${esc(code)}
                · ${group.members} member(s)
            </div>
        `;

        persist();

        toast("Joined group");
    } else {
        output.innerHTML = `
            <div class="error">
                Code not found in this browser.
                Create a demo group first.
            </div>
        `;
    }
}

/* =========================================================
   TIMETABLE
   ========================================================= */

function addTime(event) {
    event.preventDefault();

    const start =
        getElement("#start")?.value;

    const end =
        getElement("#end")?.value;

    if (!start || !end) {
        toast("Enter start and end times");
        return;
    }

    if (end <= start) {
        toast("End time must be after start");
        return;
    }

    const subject =
        getElement("#subject")?.value
            .trim();

    if (!subject) {
        toast("Enter a subject");
        return;
    }

    db.timetable.push({
        id: nextId(db.timetable),
        day:
            getElement("#day")?.value ||
            "Monday",
        start_time: start,
        end_time: end,
        subject
    });

    persist();
    render();

    toast("Class added");
}

function deleteTime(id) {
    db.timetable =
        db.timetable.filter(
            (item) => item.id !== id
        );

    persist();
    render();

    toast("Class removed");
}

/* =========================================================
   ORDER ACTIONS
   ========================================================= */

function repeatOrder(id) {
    const order =
        db.orders.find(
            (item) => item.id === id
        );

    if (!order) {
        return;
    }

    order.items.forEach((orderItem) => {
        const food =
            db.foods.find(
                (item) => item.id === orderItem.id
            );

        if (!food || !food.available) {
            return;
        }

        const existing =
            db.cart.find(
                (item) => item.id === food.id
            );

        if (existing) {
            existing.qty += orderItem.quantity;
        } else {
            db.cart.push({
                ...food,
                qty: orderItem.quantity
            });
        }
    });

    persist();

    setPage("cart");

    toast("Items added to cart");
}

function cancelOrder(id) {
    const order =
        db.orders.find(
            (item) => item.id === id
        );

    if (
        !order ||
        ["Completed", "Cancelled"].includes(
            order.status
        )
    ) {
        return;
    }

    if (!confirm("Cancel this demo order?")) {
        return;
    }

    order.status = "Cancelled";

    db.wallet += order.total;

    db.transactions.push({
        id: nextId(db.transactions),
        type: "credit",
        amount: order.total,
        note: `Refund #BH${String(
            id
        ).padStart(4, "0")}`,
        date: new Date().toLocaleString()
    });

    persist();
    render();

    toast(
        "Order cancelled and refunded"
    );
}

/* =========================================================
   AUTHENTICATION
   ========================================================= */

function toggleAuth() {
    registering = !registering;

    const nameField =
        getElement("#nameField");

    const title =
        getElement("#authTitle");

    const subtitle =
        getElement("#authSub");

    const submitButton =
        getElement("#authForm .place");

    const toggle =
        getElement("#authToggle");

    if (
        !nameField ||
        !title ||
        !subtitle ||
        !submitButton ||
        !toggle
    ) {
        return;
    }

    nameField.style.display =
        registering ? "block" : "none";

    title.textContent =
        registering
            ? "Create account"
            : "Welcome back";

    subtitle.textContent =
        registering
            ? "Create a local demo profile. No server is used."
            : "This is a frontend-only demo. No real account is created.";

    submitButton.textContent =
        registering
            ? "Create account"
            : "Login";

    toggle.textContent =
        registering
            ? "Already have an account? Login"
            : "Create an account";
}

function submitAuth(event) {
    event.preventDefault();

    const email =
        getElement("#authEmail")?.value
            .trim()
            .toLowerCase();

    const password =
        getElement("#authPassword")?.value;

    const name =
        getElement("#authName")?.value
            .trim();

    if (!email || !password) {
        toast("Enter email and password");
        return;
    }

    if (registering) {
        if (!name) {
            toast("Enter your name");
            return;
        }
        if (!db.users) db.users = [];
        if (db.users.find(u => u.email.toLowerCase() === email)) {
            toast("User already exists");
            return;
        }
        const newUser = {
            id: nextId(db.users),
            name,
            email,
            password,
            role: "student"
        };
        db.users.push(newUser);
        db.user = { id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role };
    } else {
        if (!db.users) db.users = defaultDB.users;
        const user = db.users.find(u => u.email.toLowerCase() === email && u.password === password);
        if (!user) {
            toast("Invalid credentials");
            return;
        }
        db.user = { id: user.id, name: user.name, email: user.email, role: user.role };
    }

    if (!db.wallet && db.user.role === "student") {
        db.wallet = 350;
    }

    persist();

    if (!registering && db.user.role === "faculty") {
        window.location.href = "faculty.html";
        return;
    }

    toast(
        registering
            ? "Account created"
            : `Welcome ${db.user.name}`
    );

    setPage("home");
}

/* =========================================================
   PROFILE
   ========================================================= */

function logout() {
    db.user = null;

    persist();

    setPage("home");

    toast("Logged out");
}

/* =========================================================
   BUDGET MODE
   ========================================================= */

function openBudget() {
    const modal =
        getElement("#modal");

    const body =
        getElement("#modalBody");

    if (!modal || !body) {
        return;
    }

    body.innerHTML = `
        <button
            class="close"
            id="close"
        >
            ×
        </button>

        <h2>💰 Student Budget Mode</h2>

        <p>
            Enter your daily food budget.
        </p>

        <input
            id="budget"
            type="number"
            min="1"
            max="10000"
            placeholder="Example: 100"
        >

        <button
            class="place"
            id="findBudget"
        >
            Find meals
        </button>

        <div id="budgetResult"></div>
    `;

    modal.style.display = "grid";

    getElement("#close")?.addEventListener(
        "click",
        () => {
            modal.style.display = "none";
        }
    );

    getElement("#findBudget")?.addEventListener(
        "click",
        findBudgetMeals
    );
}

function findBudgetMeals() {
    const budget =
        Math.min(
            10000,
            Math.max(
                1,
                Number(
                    getElement("#budget")?.value ||
                        0
                )
            )
        );

    let sum = 0;
    const chosen = [];

    const availableFoods =
        [...db.foods]
            .filter((food) => food.available)
            .sort(
                (a, b) =>
                    a.price - b.price
            );

    for (const food of availableFoods) {
        if (sum + food.price <= budget) {
            chosen.push(food);
            sum += food.price;
        }
    }

    const result =
        getElement("#budgetResult");

    if (!result) {
        return;
    }

    result.innerHTML = `
        <div class="budget-result">

            <b>
                Suggested within
                ${money(budget)}
            </b>

            <p>
                ${
                    chosen.length
                        ? chosen
                              .slice(0, 6)
                              .map(
                                  (food) =>
                                      `${esc(
                                          food.name
                                      )} ${money(
                                          food.price
                                      )}`
                              )
                              .join(" · ")
                        : "No combination found."
                }
            </p>

            <strong>
                Total: ${money(sum)}
            </strong>

        </div>
    `;
}

/* =========================================================
   RESET
   ========================================================= */

function resetDemoData() {
    if (
        !confirm(
            "Reset cart, wallet, orders and all demo settings?"
        )
    ) {
        return;
    }

    localStorage.removeItem(KEY);

    db = structuredClone(defaultDB);

    persist();
    applyTheme();
    render();

    toast("Demo reset");
}

/* =========================================================
   PUBLIC API / BITEHUB BRIDGE
   ========================================================= */

window.BiteHub = {
    KEY,
    get db() { return db; },
    set db(val) { db = val; },
    get state() { return state; },
    add,
    change,
    remove,
    favorite,
    checkout,
    setPage,
    toast,
    money,
    esc,
    img,
    persist,
    render,
    categories,
    icons,
    nextId
};

