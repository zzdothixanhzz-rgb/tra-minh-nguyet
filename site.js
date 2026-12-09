const contact = {
  phone: "+84328225886", // Số điện thoại in trên mặt sau hộp: 0328 225 886
  zalo: "", // URL https://zalo.me/...
  price: "", // Giá hiển thị đã được xác nhận
};

const orderLinks = document.querySelector("#order-links");
const channels = [];

if (/^\+?[0-9]{8,15}$/.test(contact.phone)) {
  channels.push({ href: "tel:" + contact.phone, label: "Gọi đặt trà" });
}

if (/^https:\/\/zalo\.me\/[a-z0-9_-]+\/?$/i.test(contact.zalo)) {
  channels.push({ href: contact.zalo, label: "Nhắn Zalo" });
}

for (const channel of channels) {
  const link = document.createElement("a");
  link.href = channel.href;
  link.textContent = channel.label;
  link.className = "button";
  orderLinks.append(link);
}

orderLinks.hidden = channels.length === 0;

if (contact.price.trim()) {
  const price = document.querySelector("#price");
  price.textContent = contact.price;
  price.hidden = false;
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
