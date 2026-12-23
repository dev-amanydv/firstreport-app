import { describe, expect, it } from "vitest";
import { sizedImage } from "./imageUrl";

describe("sizedImage", () => {
  it.each([
    ["Hindustan Times", "https://www.hindustantimes.com/ht-img/img/2026/12/22/1600x900/logo/PTI_mN2B.jpg", "https://www.hindustantimes.com/ht-img/img/2026/12/22/960x540/PTI_mN2B.jpg"],
    ["Hindustan Times, no logo", "https://www.hindustantimes.com/ht-img/img/2026/12/18/1600x900/Piyush_pLfw.jpg", "https://www.hindustantimes.com/ht-img/img/2026/12/18/960x540/Piyush_pLfw.jpg"],
    ["Mint", "https://www.livemint.com/lm-img/img/2026/12/22/1600x900/logo/Screenshot_IUFB.png", "https://www.livemint.com/lm-img/img/2026/12/22/960x540/Screenshot_IUFB.png"],
    ["The Hindu", "https://th-i.thgim.com/public/incoming/ife3tv/article71595273.ece/alternates/LANDSCAPE_1200/META.JPG", "https://th-i.thgim.com/public/incoming/ife3tv/article71595273.ece/alternates/LANDSCAPE_660/META.JPG"],
    ["BusinessLine", "https://bl-i.thgim.com/public/x5fzkq/article71440369.ece/alternates/LANDSCAPE_1200/a.jpg.jpg", "https://bl-i.thgim.com/public/x5fzkq/article71440369.ece/alternates/LANDSCAPE_660/a.jpg.jpg"],
    ["Indian Express", "https://images.indianexpress.com/2026/12/mobile-towers.jpg", "https://images.indianexpress.com/2026/12/mobile-towers.jpg?w=800"],
    ["The Quint", "https://cf-images.assettype.com/thequint/2026-12-22/or5yl4ii/a.jpeg", "https://cf-images.assettype.com/thequint/2026-12-22/or5yl4ii/a.jpeg?w=800"],
    ["India Today, with a query", "https://akm-img-a-in.tosshub.com/indiatoday/images/story/202612/a-16x9_0.jpg?VersionId=si1d6.77", "https://akm-img-a-in.tosshub.com/indiatoday/images/story/202612/a-16x9_0.jpg?VersionId=si1d6.77&size=690:388"],
    ["Times of India", "https://static.toiimg.com/photo/msid-136861274,imgsize-81344.cms", "https://static.toiimg.com/thumb/msid-136861274,width-800,resizemode-4.cms"],
    ["Economic Times", "https://img.etimg.com/thumb/width-1200,height-900,imgsize-154446,resizemode-75,msid-136937793/a.jpg", "https://img.etimg.com/thumb/width-800,height-600,resizemode-75,msid-136937793/a.jpg"],
    ["Economic Times, 16:9", "https://img.etimg.com/thumb/width-1200,height-675,imgsize-108026,resizemode-75,msid-136855766/a.jpg", "https://img.etimg.com/thumb/width-800,height-450,resizemode-75,msid-136855766/a.jpg"],
  ])("asks %s for its smaller copy", (_outlet, original, sized) => {
    expect(sizedImage(original)).toBe(sized);
    // Asking twice changes nothing, so a sized address can be passed around safely.
    expect(sizedImage(sized)).toBe(sized);
  });

  it.each([
    "https://c.ndtvimg.com/2026-12/a_625x300.jpg?im=FeatureCrop,algorithm=dnn,width=1280,height=720",
    "https://www.hindustantimes.com/ht-img/img/2026/12/22/550x309/a.jpg",
    "https://static.toiimg.com/other/a.jpg",
    "https://example.com/1600x900/logo/a.jpg",
    "not a url",
    "",
  ])("leaves %s alone", (url) => {
    expect(sizedImage(url)).toBe(url);
  });
});
