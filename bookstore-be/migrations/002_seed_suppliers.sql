-- 002: Dữ liệu mẫu ban đầu cho bảng suppliers phục vụ phát triển và kiểm thử nghiệp vụ nhập kho.
-- Dùng ON CONFLICT (code) DO NOTHING để an toàn khi chạy trên DB đã có dữ liệu.

INSERT INTO suppliers (
    code,
    name,
    tax_code,
    contact_name,
    phone,
    email,
    address,
    description,
    status
) VALUES
    (
        'NCC-001',
        'Đơn vị cung ứng Giáo trình Bách Khoa',
        '0301234001',
        'Nguyễn Hoàng Minh',
        '0901 000 001',
        'contact@ncc001.example.com',
        'Khu vực Lý Thường Kiệt, Quận 10, TP.HCM',
        'Đơn vị cung ứng giáo trình chuyên ngành cho các khoa kỹ thuật.',
        'ACTIVE'
    ),
    (
        'NCC-002',
        'Công ty Sách và Giáo dục Phương Nam',
        '0301234002',
        'Trần Thanh Hà',
        '0902 000 002',
        'contact@ncc002.example.com',
        'Khu vực Tân Bình, TP.HCM',
        'Đối tác cung ứng sách tham khảo và tài liệu học tập đại học.',
        'ACTIVE'
    ),
    (
        'NCC-003',
        'Đơn vị Phát hành Sách Tri thức',
        NULL,
        'Lê Quốc Huy',
        NULL,
        'contact@ncc003.example.com',
        'Khu vực Dĩ An, TP.HCM',
        'Đơn vị phát hành sách đã tạm ngừng hợp tác nhập mới.',
        'INACTIVE'
    ),
    (
        'NCC-004',
        'Nhà xuất bản Đại học Quốc gia TP.HCM',
        '0302468104',
        'Phạm Thị Lan Anh',
        '0283 724 2160',
        'phathanh@vnuhcm-press.example.com',
        'Khu phố 6, Phường Linh Trung, TP. Thủ Đức, TP.HCM',
        'Nhà xuất bản giáo trình chính quy cho các trường thành viên ĐHQG.',
        'ACTIVE'
    ),
    (
        'NCC-005',
        'Công ty Phát hành Sách Khoa học & Kỹ thuật',
        '0103579246',
        'Vũ Đức Thịnh',
        '0905 112 233',
        'kinhdoanh@nxbkhkt.example.com',
        '70 Trần Hưng Đạo, Hoàn Kiếm, Hà Nội',
        'Cung ứng đầu sách chuyên khảo CNTT, Điện tử và Tự động hóa.',
        'ACTIVE'
    )
ON CONFLICT (code) DO NOTHING;
