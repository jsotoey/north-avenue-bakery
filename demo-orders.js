/* SAMPLE phone orders for the demo. In the live version these come from
   the staff order page (saved to a shared list or Clover), not this file. */
window.DEMO_ORDERS = [
  {
    id: "NAB-1042", name: "Jesus Perez", phone: "2018507249", email: "jesus.perez@example.com",
    taken: "Taken by Maria, by phone", date: "Sat, Dec 5", time: "Pickup 11:00 AM",
    servings: "About 20", cake: "Tres leches", filling: "Dulce de leche", frosting: "Whipped cream",
    shape: "Round, 1 tier", colors: "White and gold",
    writing: "Felicidades Abuela", notes: "Gold sprinkles on the sides. Customer will text a photo of the design.",
    price: 95, paid: "$47.50 deposit paid", photos: 0
  },
  {
    id: "NAB-1043", name: "Ana Rodriguez", phone: "9085551234", email: "ana.rodriguez@example.com",
    taken: "Taken by Sam, in store", date: "Sun, Dec 6", time: "Pickup 2:00 PM",
    servings: "About 30", cake: "Chocolate", filling: "Chocolate mousse", frosting: "Buttercream",
    shape: "2 tiers", colors: "Pink and white",
    writing: "Happy 1st Birthday Sofia", notes: "Baby shoes topper. Wants it like the picture she has on her phone.",
    price: 150, paid: "Not paid yet", photos: 0
  },
  {
    id: "NAB-1044", name: "Mike Johnson", phone: "9735550188", email: "mike.j@example.com",
    taken: "Taken by Maria, by phone", date: "Wed, Dec 9", time: "Pickup 5:30 PM",
    servings: "Up to 10", cake: "Red velvet", filling: "Cream cheese", frosting: "Cream cheese",
    shape: "Heart", colors: "Red",
    writing: "Happy Anniversary", notes: "",
    price: 60, paid: "Paid in full", photos: 0
  }
];

/* Find an order by phone (any format, last 10 digits), email, or order number. */
window.findDemoOrder = function (q) {
  q = String(q || "").trim().toLowerCase();
  if (!q) return null;
  const digits = q.replace(/\D/g, "").slice(-10);
  const all = window.DEMO_ORDERS.concat(window.staffOrders ? window.staffOrders() : []);
  return all.find(o =>
    o.id.toLowerCase() === q ||
    (digits.length >= 10 && o.phone === digits) ||
    (q.includes("@") && o.email.toLowerCase() === q)
  ) || null;
};

/* Orders the staff page added in this browser (demo only). */
window.staffOrders = function () {
  try { return JSON.parse(localStorage.getItem("nabStaffOrders") || "[]"); } catch (e) { return []; }
};

/* An order packed into a link, so a texted link works on any phone without a database. */
window.packOrder = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
window.unpackOrder = s => { try { return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))))); } catch (e) { return null; } };
