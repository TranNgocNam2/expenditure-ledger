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
window.APP_CONFIG = {
  SUPABASE_URL: "https://YOUR_PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_ANON_PUBLIC_KEY",
};
