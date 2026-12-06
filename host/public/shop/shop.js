// Corner Shop: the test site for Rerun. It has bugs on purpose; each one is
// marked "Seeded bug" below.
const PRODUCTS = [
  { id: 'notebook', name: 'Notebook', price: 1500, inStock: true },
  { id: 'pen', name: 'Pen', price: 300, inStock: true },
  { id: 'backpack', name: 'Backpack', price: 12000, inStock: true },
  { id: 'lamp', name: 'Desk lamp', price: 8500, inStock: false },
];
const DELIVERY = { Delta: 1500, Lagos: 2500, Abuja: 3500, Rivers: 2000 };

const money = (n) => 'NGN ' + Number(n).toLocaleString('en-NG');
const $ = (selector) => document.querySelector(selector);
const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const cart = () => load('cart', []);
const product = (id) => PRODUCTS.find((p) => p.id === id);

function header() {
  const items = cart();
  // Seeded bug 7: the badge counts different products, not how many items.
  const count = items.length;
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<header><div class="in"><a class="name" href="/shop">Corner Shop</a>
      <nav><a href="/shop">Shop</a><a href="/shop/contact">Contact us</a><a href="/shop/cart">Cart (${count})</a></nav>
    </div></header>
    <div class="notice">This shop has bugs on purpose. It is the test site for Rerun.</div>`,
  );
}

function shopPage() {
  const list = $('#products');
  const show = (items, query) => {
    list.innerHTML = items.length
      ? items
          .map(
            (p) => `<div class="card"><h2>${p.name}</h2><p class="price">${money(p.price)}</p>
              ${p.inStock ? '' : '<p class="stock">Out of stock</p>'}
              <button data-add="${p.id}">Add to cart</button></div>`,
          )
          .join('')
      : `<p class="empty">No products found for "${query}".</p>`;
  };
  show(PRODUCTS);
  $('#search').addEventListener('submit', (event) => {
    event.preventDefault();
    const query = $('#query').value.trim();
    // Seeded bug 5: the search only matches the exact capital letters.
    show(PRODUCTS.filter((p) => p.name.includes(query)), query);
  });
  list.addEventListener('click', (event) => {
    const id = event.target.dataset.add;
    if (!id) return;
    // Seeded bug 9: an out-of-stock product can still be added.
    const items = cart();
    const line = items.find((item) => item.id === id);
    if (line) line.qty += 1;
    else items.push({ id, qty: 1 });
    save('cart', items);
    save('touched', true);
    location.reload();
  });
}

function cartPage() {
  const body = $('#lines');
  const render = () => {
    const items = cart();
    const discount = load('discount', 0);
    body.innerHTML = items.length
      ? items
          .map((item, i) => {
            const p = product(item.id);
            return `<tr><td>${p.name}</td>
              <td><input type="number" aria-label="Quantity for ${p.name}" data-qty="${i}" value="${item.qty}"></td>
              <td>${money(p.price * item.qty)}</td>
              <td><button class="plain" data-remove="${i}">Remove</button></td></tr>`;
          })
          .join('')
      : '<tr><td colspan="4" class="empty">Your cart is empty.</td></tr>';
    const subtotal = items.reduce((sum, item) => sum + product(item.id).price * item.qty, 0);
    const units = items.reduce((sum, item) => sum + item.qty, 0);
    // Seeded bug 1: the total is rebuilt from the average price per item, so
    // an emptied cart divides zero by zero.
    const base = load('touched', false) ? (subtotal / units) * units : subtotal;
    const total = base * (1 - discount / 100);
    $('#subtotal').textContent = 'Subtotal: ' + money(subtotal);
    $('#discount').textContent = discount ? `Discount: ${discount}%` : '';
    $('#total').textContent = 'Total: ' + money(total);
  };
  render();
  body.addEventListener('change', (event) => {
    const index = event.target.dataset.qty;
    if (index === undefined) return;
    const items = cart();
    // Seeded bug 2: a negative quantity is accepted.
    items[index].qty = Number(event.target.value);
    save('cart', items);
    render();
  });
  body.addEventListener('click', (event) => {
    if (event.target.dataset.remove === undefined) return;
    const items = cart();
    // Seeded bug 10: Remove always takes out the first line.
    items.splice(0, 1);
    save('cart', items);
    render();
  });
  $('#apply').addEventListener('click', () => {
    const code = $('#code').value.trim().toUpperCase();
    if (code !== 'SAVE10') {
      $('#code-message').textContent = 'That code is not valid.';
      return;
    }
    // Seeded bug 3: the same code can be applied again and again.
    save('discount', load('discount', 0) + 10);
    $('#code-message').textContent = 'Code applied.';
    render();
  });
}

function checkoutPage() {
  const state = $('#state');
  const names = Object.keys(DELIVERY);
  const showDelivery = () => {
    // Seeded bug 6: choosing Lagos shows the delivery line for Abuja.
    const chosen = state.value === 'Lagos' ? names[names.indexOf('Lagos') + 1] : state.value;
    $('#delivery').textContent = `Delivery to ${chosen}: ${money(DELIVERY[chosen])}`;
  };
  showDelivery();
  state.addEventListener('change', showDelivery);
  $('#order').addEventListener('submit', (event) => {
    event.preventDefault();
    const out = $('#result');
    const name = $('#name').value.trim();
    const email = $('#email').value.trim();
    if (!name) {
      out.className = 'message error';
      out.textContent = 'Please enter your full name.';
      return;
    }
    // Seeded bug 4: an empty email address is accepted.
    out.className = 'message';
    out.textContent = `Order placed. A receipt was sent to ${email}.`;
    save('cart', []);
  });
}

function contactPage() {
  $('#contact').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = { name: $('#your-name').value.trim(), message: $('#message').value.trim() };
    const out = $('#result');
    if (!form.message) {
      out.className = 'message error';
      out.textContent = 'Please write a message.';
      return;
    }
    // Seeded bug 8: the thank-you line reads a field that does not exist.
    out.className = 'message';
    out.textContent = `Thanks, ${form.fullName}. We will reply soon.`;
  });
}

header();
({ shop: shopPage, cart: cartPage, checkout: checkoutPage, contact: contactPage })[document.body.dataset.page]?.();
