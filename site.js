const contact = {
  phone: "+84328225886", // Số điện thoại in trên mặt sau hộp: 0328 225 886
  zalo: "https://zalo.me/0328225886", // URL https://zalo.me/...
  price: "", // Giá hiển thị đã được xác nhận
};

// Thông tin pháp lý: điền khi có giấy tờ. Dòng nào để trống sẽ được ẩn.
const legal = {
  maSo: "", // Số giấy chứng nhận đăng ký hộ kinh doanh
  ngayCap: "", // Ví dụ: 12/03/2024
  noiCap: "", // Ví dụ: Phòng Tài chính – Kế hoạch …
  email: "", // Ví dụ: tenban@gmail.com
};

for (const el of document.querySelectorAll("[data-legal]")) {
  const value = (legal[el.dataset.legal] || "").trim();
  el.textContent = value;
  if (el.dataset.legal === "email" && value) el.href = "mailto:" + value;
}
for (const row of document.querySelectorAll("[data-legal-row]")) {
  row.hidden = !(legal[row.dataset.legalRow] || "").trim();
}

const orderLinks = document.querySelector("#order-links");
const contactLinks = document.querySelector("#contact-links");
const channels = [];

if (/^\+?[0-9]{8,15}$/.test(contact.phone)) {
  const shownPhone = contact.phone.replace(/^\+84/, "0").replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");
  channels.push({ href: "tel:" + contact.phone, label: "Gọi đặt trà · " + shownPhone, footer: "Điện thoại: " + shownPhone });
}

if (/^https:\/\/zalo\.me\/[a-z0-9_-]+\/?$/i.test(contact.zalo)) {
  channels.push({ href: contact.zalo, label: "Nhắn Zalo", footer: "Nhắn Zalo" });
}

for (const channel of channels) {
  const link = document.createElement("a");
  link.href = channel.href;
  link.textContent = channel.label;
  const footerLink = link.cloneNode(true);
  footerLink.textContent = channel.footer;
  link.className = "button";
  orderLinks?.append(link);
  contactLinks?.append(footerLink);
}

for (const box of [orderLinks, contactLinks]) {
  if (box) box.hidden = channels.length === 0;
}

const priceEl = document.querySelector("#price");
if (priceEl && contact.price.trim()) {
  priceEl.textContent = contact.price;
  priceEl.hidden = false;
}

const boxShowcase = document.querySelector(".box-showcase");
const boxToggle = document.querySelector(".box-toggle");
if (boxShowcase && boxToggle) {
  boxToggle.addEventListener("click", () => {
    const paused = boxShowcase.classList.toggle("paused");
    boxToggle.setAttribute("aria-pressed", String(paused));
    boxToggle.textContent = paused ? "Tiếp tục xoay" : "Tạm dừng xoay";
  });
}

// Nút nổi về đầu trang: hiện khi khách đã cuộn xuống, bấm vào thì trở lên trên cùng.
const toTop = document.createElement("button");
toTop.type = "button";
toTop.className = "to-top";
toTop.title = "Về đầu trang";
toTop.setAttribute("aria-label", "Về đầu trang");
toTop.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V4M5 11l7-7 7 7"/></svg>';
toTop.addEventListener("click", () => {
  window.scrollTo({ top: 0 }); // Trượt êm theo scroll-behavior trong styles.css
  document.querySelector(".header .brand")?.focus({ preventScroll: true });
});
const updateToTop = () => toTop.classList.toggle("show", window.scrollY > 300);
window.addEventListener("scroll", updateToTop, { passive: true });
document.body.append(toTop);
updateToTop();
