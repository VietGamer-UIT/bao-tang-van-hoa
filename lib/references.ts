/**
 * Reference material of the archive: shown on /references and listed by the
 * MCP server (lib/mcp). Metadata only, never the text of the documents.
 */

export type Ref = {
  name: string;
  sptName?: string;
  desc?: string;
  url?: string;
};

export const refFanpages: Ref[] = [
  {
    name: "Hoa văn Đại Việt",
    url: "https://www.facebook.com/hoavandaiviet",
  },
  {
    name: "Đại Việt phong hoa - 大越豐華",
    url: "https://www.facebook.com/Daivietphonghoa",
  },
  {
    name: "Bác văn ước lễ - 博文約禮",
    url: "https://www.facebook.com/bacvanuocle",
  },
  {
    name: "Huyền tinh tác đấu - 懸星作枓",
    url: "https://www.facebook.com/huyentinhtacdau",
  },
  {
    name: "Lược sử tộc Việt",
    url: "https://www.facebook.com/lstvfanpage",
  },
  {
    name: "Đại Việt thần thoại",
    url: "https://www.facebook.com/profile.php?id=61571214249611",
  },
  {
    name: "Made in Vietnam",
    url: "https://www.facebook.com/madeinvietnam2024",
  },
  {
    name: "Tòn lon ton",
    url: "https://www.tiktok.com/@tonlonton92",
  },
  {
    name: "Địa phương chí",
    url: "https://www.tiktok.com/@diaphuongchi",
  },
  {
    name: "Bửu liên - Đi cùng di sản",
    url: "https://www.tiktok.com/@buulien.dicungdisan",
  },
];

export const refGroups: Ref[] = [
  {
    name: "Hoàng triều Hậu Lê",
    url: "https://www.facebook.com/groups/423701537299844",
  },
  {
    name: "Đại Việt cổ phong",
    url: "https://www.facebook.com/groups/630359420385614",
  },
  {
    name: "Huế cổ phong",
    url: "https://www.facebook.com/groups/462469104898861",
  },
  {
    name: "Hoa văn cổ",
    url: "https://www.facebook.com/groups/24094649860154804",
  },
];

export const refRes: Ref[] = [
  {
    name: "Hoa văn Đại Việt",
    url: "https://hoavandaiviet.vn/",
  },
  {
    name: "Đại Nam hoa văn mạn lục",
    url: "https://drive.google.com/drive/folders/1EWKhUWLbnvn9UmI-2ZGx7NnSZkqrymtm?usp=sharing",
  },
  {
    name: "Thi viện",
    url: "https://www.thivien.net/",
  },
  {
    name: "Từ điển Hán Nôm",
    url: "https://hvdic.thivien.net/",
  },
];

export const refBooks: Ref[] = [
  {
    name: "嶺南摭怪",
    sptName: "Lĩnh Nam chích quái",
    desc: "Những chuyện thần thánh, ma quỷ kỳ dị ở nước ta.",
  },
  {
    name: "越甸幽靈集 (Lý Tế Xuyên, 1329)",
    sptName: "Việt điện u linh tập",
    desc: "Những thần tích ở nước ta.",
  },
  {
    name: "A Description of the Kingdom of Tonqueen (Samuel Baron, 1685)",
    sptName: "Mô tả vương quốc Đàng Ngoài",
    desc: "Ghi chép tổng hợp về phong tục, tập quán, trang phục,... ở vùng Bắc bộ thời Lê Trung hưng.",
  },
  {
    name: "Les symboles, les emblèmes et les accessoires du culte chez les Annamites (Gustave Dumoutier, 1891)",
    sptName: "Biểu tượng, phù hiệu và đồ thờ của người An Nam",
    desc: "Mỹ thuật cổ trong các vật phẩm tâm linh truyền thống Việt Nam.",
    url: "https://archive.org/details/MN40218ucmf_6/mode/1up",
  },
  {
    name: "Psychologie du peuple Annamites (Paul Giran, 1904)",
    sptName: "Tâm lý người An Nam",
    desc: "Tính cách dân tộc, tiến trình lịch sử, tri thức, xã hội và chính trị.",
  },
  {
    name: "Le rituel funéraire des Annamites (Gustave Dumoutier, 1904)",
    sptName: "Tang lễ của người An Nam",
    desc: "Nghiên cứu dân tộc học về tín ngưỡng cổ truyền.",
    url: "https://archive.org/details/lerituelfunerair00dumo/mode/1up",
  },
  {
    name: "Technique du peuple Annamite (Henri Oger, 1909)",
    sptName: "Kỹ thuật của người An Nam",
    desc: "Ghi chép tổng hợp về phong tục, tập quán, trang phục,... ở vùng Bắc bộ thời Pháp thuộc.",
  },
  {
    name: "Magie & religion annamites (Paul Giran, 1912)",
    sptName: "Phù thuật & Tín ngưỡng An Nam",
    desc: "Nhập môn triết học văn minh của người An Nam.",
  },
  {
    name: "Việt Nam phong tục (Phan Kế Bính, 1915)",
    desc: "Sách ghi chép những phong tục ở nước ta.",
  },
  {
    name: "Historique du musée, Sélection d'objets d'art et meubles conserves au musée Khai-Dinh et notices les concernant (P.Jabouille - J.H. Peyssonnaux, 1931)",
    sptName: "Lược sử Bảo tàng, Tuyển tập hiện vật tại bảo tàng Khải Định",
    desc: "Tuyển tập hiện vật ở Bảo tàng Khải Định",
    url: "https://humazur.univ-cotedazur.fr/files/original/b5bd6b7ef65d74311255ea42f2d2e0134e6a6058.pdf",
  },
  {
    name: "Ngàn năm áo mũ (Trần Quang Đức, 2013)",
    desc: "Lịch sử trang phục Việt Nam giai đoạn 1009 - 1945.",
  },
  {
    name: "Bulletin des Amis du Vieux Hué (BAVH) (Léopold Cadière, 1914 - 1944)",
    sptName: "Hội Những người bạn Cố đô Huế",
    desc: "Ghi chép tổng hợp về phong tục, tập quán, trang phục,... ở Huế thời Pháp thuộc.",
  },

  {
    name: "Lôi động, Tinh phi (Đông Nguyễn, Kaovjets Ngujens)",
    desc: "Khảo cứu về súng đạn người Việt.",
  },
  {
    name: "Kì công diệu nghệ (Đông Nguyễn, Kaovjets Ngujens, Phan Cẩm Thượng (hiệu đính))",
    desc: "Một số kỹ thuật và công nghệ trên dải đất hình chữ S trước thế kỷ XX.",
  },
  {
    name: "Thần Long Kích Thủy (Đông Nguyễn, Kaovjets Ngujens, Đỗ Thái Bình - Trần Trọng Dương (hiệu đính))",
    desc: "Lịch sử thuyền chiến Việt Nam.",
  },
];

export const museums: Ref[] = [
  {
    name: "Musée du Quai Branly - Jacques Chirac",
    url: "https://collections.quaibranly.fr",
  },
  {
    name: "École Française d'extrême-orient (Viện Viễn đông bác cổ)",
    url: "https://www.efeo.fr/",
  },
  {
    name: "Bảo tàng Mỹ thuật Việt Nam",
    url: "https://www.facebook.com/baotangmythuat",
  },
  {
    name: "Bảo tàng Lịch sử Thành phố Hồ Chí Minh",
    url: "https://www.facebook.com/baotanglichsu",
  },
  {
    name: "Bảo tàng Lịch sử Quốc gia",
    url: "https://www.facebook.com/BTLSQG.VNMH",
  },
  {
    name: "Trung tâm Bảo tồn Di tích Cố đô Huế",
    url: "https://www.facebook.com/hueworldheritage.org.vn",
  },
];
