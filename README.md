# Biên mục 7 trường Nghị định 30 (ứng dụng Windows)

Mã nguồn độc lập, tách từ "Công cụ hỗ trợ chỉnh lý" 1.8.1. Khi đã phát hành, giữ nguyên `productName` ngoài cùng và `appId` trong `package.json`: đổi là mất dữ liệu của người dùng và bộ cài không nâng cấp được bản cũ.

Bóc tách văn bản hành chính từ PDF và hình ảnh, ghi ra Excel hoặc nối vào file biên mục mẫu. Prompt, schema, thứ tự model và phần hậu xử lý giữ nguyên văn từ bản web, nằm trong `electron/extractor.ts` và `src/services/geminiService.ts`. Khung ba cột: `src/DocumentTool.tsx`. Ghi theo mẫu: `electron/template.ts`.

## Dùng
1. Lần đầu mở, nhập khóa Gemini API trong **Cấu hình**, chọn model (mặc định "Tự động" như bản web).
2. **Chọn thư mục** (gồm cả thư mục con), hoặc kéo thả file.
3. Nếu cần, **Chọn file biên mục mẫu** (.xlsx). Mẫu "Mục lục văn bản, tài liệu": mỗi file thành một khối, ô vàng ghi tên file, các khối nối tiếp trong cùng sheet. Mẫu dạng bảng thường: mỗi văn bản một dòng. Kết quả ghi vào file mới `<tên mẫu> - kết quả.xlsx`.
4. Bấm **Bắt đầu**. Bấm vào từng file để xem nội dung bóc tách và trang PDF.

Tài liệu được gửi tới Google Gemini để đọc nên cần Internet.

## Giao diện theo mùa
`src/themes/`: danh sách và bảng chọn (`Theme.tsx`), cảnh (`Scenes.tsx`, `TetScene.tsx`), hình vẽ (`*Art.tsx`), hiệu ứng (`fireworks.ts`, `drift.ts`), bảng màu (`themes.css`). Chọn bằng nút bảng màu ở góc phải.

## Dựng lại
    npm install
    npm start        # chạy thử
    npm run dist     # tạo bộ cài trong release/
