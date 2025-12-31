
import { GoogleGenAI, Type } from "@google/genai";
import { getAiClient } from "./keyService";

const cleanJsonResponse = (text: string) => {
  return text.replace(/```json|```/g, "").trim();
};

export const fileToGenerativePart = async (file: File) => {
  return new Promise<{ mimeType: string, data: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve({ mimeType: file.type, data: (reader.result as string).split(',')[1] });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export const generatePersonificationScript = async (
  healthKeyword: string,
  ctaProduct: string,
  frameCount: number,
  gender: string,
  voice: string
): Promise<string[]> => {
  const ai = getAiClient();
  
  let dialectInstruction = "";
  if (voice === 'Miền Bắc') {
    dialectInstruction = `
      VĂN PHONG MIỀN BẮC (HÀ NỘI):
      - Sử dụng từ đệm: "nhé", "ạ", "thế", "đấy", "vậy", "vâng", "chứ".
      - Cách dùng từ: "không", "vẫn", "thế này".
      - TUYỆT ĐỐI KHÔNG dùng các từ miền Nam như: nha, nè, nghen, thiệt, hông, vầy.
    `;
  } else {
    dialectInstruction = `
      VĂN PHONG MIỀN NAM (SÀI GÒN):
      - Sử dụng từ đệm: "nha", "nè", "nghen", "hen", "đó", "vầy", "nghen", "ha".
      - Cách dùng từ: "hông" (thay cho không), "thiệt" (thay cho thật), "dễ thương", "hết sảy".
      - TUYỆT ĐỐI KHÔNG dùng các từ miền Bắc như: nhé, ạ, thế, đấy, chả, vâng.
    `;
  }

  const prompt = `
    Nhiệm vụ: Tạo kịch bản TikTok nhân hóa bộ phận cơ thể.
    Chủ đề sức khỏe: "${healthKeyword}"
    Sản phẩm CTA: "${ctaProduct}"
    Số khung hình: ${frameCount}
    Giới tính nhân vật: ${gender}
    Giọng điệu: ${voice}
    
    Cấu trúc kịch bản:
    - Các khung đầu: Hook (mở đầu gây sốc/tò mò).
    - Các khung giữa: Body (nỗi đau/giải pháp từ góc nhìn bộ phận cơ thể).
    - Các khung kế cuối: Giới thiệu công dụng sản phẩm "${ctaProduct}".
    - Khung cuối: CTA kêu gọi hành động.

    YÊU CẦU NGÔN NGỮ:
    - Giọng điệu: ${voice}. ${dialectInstruction}
    - Phong cách: Suồng sã, đời thường, dùng slang Gen Z (ví dụ: "ét ô ét", "chê", "mãi mận", "ra dẻ", "cứu tui"), châm biếm, hài hước thâm thúy.
    - Ngôi xưng: "Tôi" (bộ phận cơ thể) và "Bạn" (chủ nhân).
    - Độ dài: Bắt buộc từ 160-190 ký tự mỗi đoạn.

    YÊU CẦU ĐẦU RA:
    - Trả về đúng ${frameCount} đoạn kịch bản.
    - Kết quả là một mảng JSON các chuỗi ký tự.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: { parts: [{ text: prompt }] },
      config: { 
        responseMimeType: "application/json",
        responseSchema: { type: Type.ARRAY, items: { type: Type.STRING } }
      }
    });
    return JSON.parse(cleanJsonResponse(response.text || '[]'));
  } catch (e) {
    console.error("Script generation failed", e);
    return [];
  }
};

export const generatePersonificationImage = async (
  script: string,
  productImages: any[],
  healthKeyword: string,
  ctaProduct: string,
  gender: string,
  regenNote: string = ""
): Promise<string> => {
  const ai = getAiClient();
  
  const isProductSection = script.toLowerCase().includes(ctaProduct.toLowerCase()) || 
                          script.toLowerCase().includes("sản phẩm") || 
                          script.toLowerCase().includes("cta");

  const prompt = `
    Style: 3D Animation Pixar/Disney style, vibrant colors, high quality.
    Setting: Inside the human body (stylized and clean).
    Character: A personified body part related to "${healthKeyword}". 
    Gender identity of character: ${gender}.
    The character must be cute/funny with expressive face, arms, legs, and a moving mouth. 
    Personality: Sassy, bossy, or pitiful based on context.
    
    Action: "${script}".
    ${isProductSection ? `The character is naturally holding or using the product: "${ctaProduct}".` : ""}
    
    MANDATORY: 
    - NO TEXT, NO SUBTITLES, NO OVERLAYS.
    - 3D CGI look.
    ${regenNote ? `Additional instruction: ${regenNote}` : ""}
  `;

  const contents: any[] = [{ text: prompt }];
  productImages.forEach(img => contents.push({ inlineData: img }));

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: { parts: contents },
      config: { imageConfig: { aspectRatio: "9:16" } }
    });
    const imgPart = response.candidates?.[0]?.content?.parts.find(p => p.inlineData);
    return imgPart ? `data:image/png;base64,${imgPart.inlineData.data}` : "";
  } catch (e) {
    console.error("Image generation failed", e);
    throw e;
  }
};

export const generatePersonificationVeoPrompt = async (
  script: string,
  healthKeyword: string,
  gender: string,
  voice: string
): Promise<string> => {
  const ai = getAiClient();
  const systemPrompt = `
    Bạn là chuyên gia viết prompt cho AI Video (VEO-3). Dựa trên kịch bản nhân hóa: "${script}", hãy tạo một prompt video hoàn chỉnh.
    
    CẤU TRÚC PROMPT (VIẾT LIỀM MẠCH TRÊN 1 DÒNG):
    Đoạn 1: Nhân vật & bối cảnh. (Mô tả bộ phận cơ thể liên quan đến ${healthKeyword} được nhân hóa thành nhân vật 3D sống động có tay chân, bối cảnh bên trong cơ thể, giới tính phong cách ${gender}).
    Đoạn 2: Hành động & tương tác. (Mô tả nhân vật đang nói chuyện hoặc hành động khớp với kịch bản, không tự ý thêm sản phẩm lạ trừ khi kịch bản yêu cầu).
    Đoạn 3: Góc quay & chuyển động máy. (Sáng tạo các chuyển động máy camera 3D mượt mà).
    Đoạn 4: Hậu cảnh & đạo cụ. (Mô tả chi tiết môi trường nội tạng được nghệ thuật hóa).
    Đoạn 5: Lời thoại (QUAN TRỌNG NHẤT):
    ✨ Model speaks in ${voice} voice (${gender === 'Nữ' ? 'Female' : 'Male'}): "${script}"
    Đoạn 6: Thông số kỹ thuật. (9:16, 4K, Realistic style, Cinematic lighting, 3D Animation style).

    YÊU CẦU ĐẦU RA: Chỉ trả về 1 dòng văn bản duy nhất bằng Tiếng Việt.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: { parts: [{ text: systemPrompt }] }
  });
  return response.text?.trim().replace(/\n/g, ' ') || "";
};
