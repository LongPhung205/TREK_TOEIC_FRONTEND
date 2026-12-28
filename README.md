<div align="center">

# TREK TOEIC · Frontend

Nền tảng web hỗ trợ học tập và luyện thi TOEIC.

[🌐 Mở bản demo](http://18.139.161.127:8081/)

</div>

## Giới thiệu

Ứng dụng phục vụ học viên, giáo viên và quản trị viên với các khu vực học tập, luyện thi và quản lý lớp học.

| Khu vực | Nội dung |
| --- | --- |
| Học tập | Khóa học, đăng ký học và kế hoạch ôn tập |
| Luyện thi | Bài thi trực tuyến, tiến độ và kết quả |
| Lớp học | Lịch học, điểm danh và lớp học trực tuyến |
| Quản trị | Các trang quản lý dành cho đội ngũ vận hành |

## Công nghệ

- Angular 18 và TypeScript
- RxJS và Taiga UI
- LiveKit client cho lớp học trực tuyến

## Chạy local

### Yêu cầu

- Node.js 20 trở lên
- npm
- Backend local nếu cần sử dụng các chức năng gọi API

### Cài đặt và khởi động

Tại thư mục `Frontend/trektoeic`, chạy:

```bash
npm ci
npm start
```

Ứng dụng local mặc định chạy tại `http://localhost:4200`. Môi trường development được cấu hình để kết nối Backend local.

## Kiểm tra và build

```bash
npm run lint
npm test -- --watch=false --browsers=ChromeHeadless
npm run build
```

Build production được tạo trong thư mục `dist/`.