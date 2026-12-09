# Trà Đinh Minh Nguyệt

Website giới thiệu Trà Đinh Minh Nguyệt, Văn Hán, Thái Nguyên.
Trang tĩnh gồm HTML, CSS và JavaScript thuần: không cần cài đặt, không cần build.

Trang chạy trên **GitHub Pages**. Mỗi lần lưu thay đổi (commit) vào nhánh `main`,
trang online tự cập nhật sau khoảng 1 phút.

## Cấu trúc

```
index.html        # Toàn bộ nội dung trang
styles.css        # Giao diện
site.js           # Số điện thoại, Zalo, giá bán; nút tạm dừng hộp 3D
assets/           # Logo, ảnh (.webp), font Lora, ảnh hộp 3D
```

## Sửa nhanh trên GitHub

1. Mở file cần sửa trên GitHub, bấm biểu tượng bút chì (Edit).
2. Sửa xong bấm **Commit changes**.
3. Đợi khoảng 1 phút rồi tải lại trang online.

Những chỗ hay sửa:

| Muốn sửa | File | Ở đâu |
| --- | --- | --- |
| Số điện thoại, Zalo, giá bán | `site.js` | Khối `contact` ở đầu file |
| Chữ, thông số hộp, cách pha | `index.html` | Tìm theo tiêu đề của phần đó |
| Màu sắc | `styles.css` | Khối `:root` ở đầu file |
| Ảnh | `assets/` | Tải ảnh mới lên rồi đổi tên file trong `index.html` |

Giá bán và Zalo đang để trống nên chưa hiện trên trang. Điền vào `site.js`, ví dụ
`price: "850.000 đ / hộp"` và `zalo: "https://zalo.me/0328225886"`, là trang tự hiện.

## Xem thử trên máy

```powershell
python -m http.server 8765
```

Rồi mở http://localhost:8765.
