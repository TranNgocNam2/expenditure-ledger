// ---------------------------------------------------------------------
//  CẤU HÌNH SUPABASE
//  1. Copy file này thành  config.js   (cùng thư mục)
//  2. Điền URL và anon key của project Supabase vào bên dưới
//  3. KHÔNG commit config.js lên git (đã có trong .gitignore)
//
//  Lấy ở đâu:  Supabase Dashboard -> Project Settings -> API
//    - Project URL      -> SUPABASE_URL
//    - Project API keys -> anon / public  -> SUPABASE_ANON_KEY
//
//  anon key được thiết kế để dùng ở phía trình duyệt nên để ở đây là an toàn,
//  miễn là bạn đã bật Row Level Security (file schema.sql đã bật sẵn).
// ---------------------------------------------------------------------
// Cấu hình Supabase — KHÔNG commit file này (đã có trong .gitignore)
window.APP_CONFIG = {
  SUPABASE_URL: "https://vruaqdbpruiudnlzvzlg.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_0kWu55D8zZUjUZPF-2HDdA_KMCGr2h9",
};
