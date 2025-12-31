
import React, { useState, useRef, useEffect } from 'react';
import * as service from '../services/videoPovService';
import { PovScriptSegment } from '../types';

declare var JSZip: any;

const STYLES = [
    { id: 'tâm sự trải lòng', label: 'Tâm sự trải lòng (Deep/Emotional)' },
    { id: 'vui vẻ hài hước', label: 'Vui vẻ hài hước (Funny/Humorous)' },
    { id: 'kịch tính & cảm xúc', label: 'Kịch tính & cảm xúc (Dramatic)' },
    { id: 'chuyên gia phân tích', label: 'Chuyên gia phân tích (Analytical)' },
    { id: 'kể chuyện drama', label: 'Kể chuyện Drama (Storytelling)' },
    { id: 'vlog đời thường', label: 'Vlog đời thường (Daily Vlog)' },
    { id: 'hào hứng bắt trend', label: 'Hào hứng - Bắt trend (Excited/Trendy)' },
    { id: 'thư giãn healing', label: 'Thư giãn - Healing (Chill)' },
    { id: 'châm biếm sarki', label: 'Châm biếm - Sarky (Sarcastic)' }
];

const SCENE_COUNT_OPTIONS = Array.from({ length: 20 }, (_, i) => {
    const count = i + 3;
    const seconds = count * 8;
    return { count, label: `${count} cảnh - ${seconds}s` };
});

const VideoPovModule: React.FC = () => {
  const storageKey = "videopov_project_v13";
  const [state, setState] = useState<any>({
    videoFile: null,
    videoPreviewUrl: null,
    originalScriptInput: '',
    analysis: '',
    isAnalyzing: false,
    style: 'châm biếm sarky',
    gender: 'Nữ',
    voice: 'Miền Bắc',
    imageStyle: 'Realistic',
    characterDescription: '',
    contextNote: '',
    segmentCount: 5,
    faceFile: null,
    facePreviewUrl: null,
    isGeneratingScript: false,
    segments: []
  });

  const videoInputRef = useRef<HTMLInputElement>(null);
  const faceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === 'object') {
            setState((p:any)=>({
                ...p, 
                ...parsed, 
                videoFile: null, 
                videoPreviewUrl: null, 
                faceFile: null, 
                facePreviewUrl: null,
                segments: (parsed.segments || []).map((seg: any) => ({
                    ...seg,
                    image: seg.image || { url: '', loading: false, regenNote: '' },
                    videoPrompt: seg.videoPrompt || { text: '', loading: false, visible: false }
                }))
            }));
          }
      }
    } catch (e) {
      console.warn("Could not load VideoPov state", e);
    }
  }, []);

  useEffect(() => {
    try {
      const { videoFile, videoPreviewUrl, faceFile, facePreviewUrl, segments, isAnalyzing, isGeneratingScript, ...persistent } = state;
      const safeSegments = (segments || []).map((seg: any) => ({
        ...seg,
        image: { ...(seg.image || {}), url: '' }
      }));
      localStorage.setItem(storageKey, JSON.stringify({ ...persistent, segments: safeSegments }));
    } catch (e) {
      console.error("Storage quota exceeded", e);
    }
  }, [state]);

  useEffect(() => {
    const handleExport = () => {
      const exportData = state.segments.map((seg: any, index: number) => ({
        stt: index + 1,
        inputs: {
          originalAnalysis: state.analysis,
          characterDescription: state.characterDescription,
          contextNote: state.contextNote,
          settings: {
            style: state.style,
            gender: state.gender,
            voice: state.voice,
            imageStyle: state.imageStyle
          }
        },
        script: seg.content,
        outputImage: seg.image?.url || '',
        videoPrompt: seg.videoPrompt?.text || ''
      }));

      window.dispatchEvent(new CustomEvent('EXPORT_DATA_READY', { 
        detail: { data: exportData, moduleName: 'Video_POV' } 
      }));
    };

    const smartFind = (obj: any, keys: string[]) => {
      const lowerKeys = keys.map(k => k.toLowerCase());
      const foundKey = Object.keys(obj || {}).find(k => lowerKeys.includes(k.toLowerCase()));
      return foundKey ? obj[foundKey] : undefined;
    };

    const handleImport = async (e: any) => {
      const importedData = e.detail;
      if (!Array.isArray(importedData)) return;

      const firstItem = importedData[0];
      const inputs = smartFind(firstItem, ['inputs', 'input', 'data']) || {};
      const settings = smartFind(inputs, ['settings', 'config']) || {};

      const newState = {
        ...state,
        analysis: smartFind(inputs, ['originalAnalysis', 'analysis', 'phân tích']) || state.analysis,
        characterDescription: smartFind(inputs, ['characterDescription', 'character']) || state.characterDescription,
        contextNote: smartFind(inputs, ['contextNote', 'context', 'bối cảnh']) || state.contextNote,
        style: smartFind(settings, ['style', 'phong cách']) || state.style,
        gender: smartFind(settings, ['gender', 'giới tính']) || state.gender,
        voice: smartFind(settings, ['voice', 'giọng']) || state.voice,
        imageStyle: smartFind(settings, ['imageStyle']) || state.imageStyle,
        segmentCount: importedData.length,
        segments: []
      };

      const total = importedData.length;
      for (let i = 0; i < total; i++) {
        const item = importedData[i];
        
        newState.segments.push({
          id: i + 1,
          content: smartFind(item, ['script', 'content', 'kịch bản', 'text']) || '',
          image: { 
            url: smartFind(item, ['outputImage', 'image', 'base64']) || '', 
            loading: false, 
            regenNote: '' 
          },
          videoPrompt: { 
            text: smartFind(item, ['videoPrompt', 'prompt']) || '', 
            loading: false, 
            visible: true 
          }
        });

        const percent = Math.round(((i + 1) / total) * 100);
        window.dispatchEvent(new CustomEvent('IMPORT_DATA_PROGRESS', { detail: { percent, complete: i === total - 1 } }));
        await new Promise(r => setTimeout(r, 100));
      }

      setState(newState);
    };

    window.addEventListener('REQUEST_EXPORT_DATA', handleExport);
    window.addEventListener('REQUEST_IMPORT_DATA', handleImport);
    return () => {
      window.removeEventListener('REQUEST_EXPORT_DATA', handleExport);
      window.removeEventListener('REQUEST_IMPORT_DATA', handleImport);
    };
  }, [state]);

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        setState((p:any)=>({...p, videoFile: file, videoPreviewUrl: URL.createObjectURL(file), originalScriptInput: ''}));
    }
  };

  const handleFaceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        setState((p:any)=>({...p, faceFile: file, facePreviewUrl: URL.createObjectURL(file)}));
    }
  };

  const handleAnalyze = async () => {
    if (!state.videoFile && !state.originalScriptInput.trim()) return;
    setState((p:any)=>({...p, isAnalyzing: true}));
    try {
        let res = "";
        if (state.videoFile) {
            res = await service.analyzeVideoContent(state.videoFile);
        } else {
            res = await service.analyzeTextContent(state.originalScriptInput);
        }
        setState((p:any)=>({...p, analysis: res, isAnalyzing: false}));
    } catch(e) {
        setState((p:any)=>({...p, isAnalyzing: false}));
    }
  };

  const handleGenScript = async () => {
      if (!state.analysis) return;
      setState((p:any)=>({...p, isGeneratingScript: true}));
      try {
          const scripts = await service.generatePovSegments(
              state.analysis, 
              state.style, 
              state.segmentCount, 
              state.gender, 
              state.voice,
              state.characterDescription,
              state.contextNote
          );
          const newSegments: PovScriptSegment[] = scripts.map((content: string, i: number) => ({
              id: i + 1,
              content: content,
              image: { url: '', loading: false, regenNote: '' },
              videoPrompt: { text: '', loading: false, visible: false }
          }));
          setState((p:any)=>({...p, segments: newSegments, isGeneratingScript: false}));
      } catch(e) {
          setState((p:any)=>({...p, isGeneratingScript: false}));
      }
  };

  const handleGenImage = async (id: number) => {
      const seg = state.segments.find((s:any)=>s.id === id);
      if (!seg) return;
      setState((p:any)=>({...p, segments: p.segments.map((s:any)=>s.id===id?{...s, image:{...s.image, loading:true}}:s)}));
      try {
          const facePart = state.faceFile ? await service.fileToGenerativePart(state.faceFile) : null;
          const url = await service.generatePovImage(
              seg.content, 
              facePart, 
              state.gender, 
              state.characterDescription,
              seg.image.regenNote,
              state.imageStyle
          );
          setState((p:any)=>({...p, segments: p.segments.map((s:any)=>s.id===id?{...s, image:{...s.image, url, loading:false}}:s)}));
      } catch(e) {
          setState((p:any)=>({...p, segments: p.segments.map((s:any)=>s.id===id?{...s, image:{...s.image, loading:false}}:s)}));
      }
  };

  const handleGenPrompt = async (id: number) => {
      setState((p:any)=>({...p, segments: p.segments.map((s:any)=>s.id===id?{...s, videoPrompt:{...s.videoPrompt, loading:true, visible:true}}:s)}));
      try {
          const seg = state.segments.find((s:any)=>s.id === id);
          const prompt = await service.formatVideoPrompt(
              seg.content, 
              state.gender, 
              state.voice,
              state.characterDescription,
              state.contextNote,
              state.imageStyle
          );
          setState((p:any)=>({...p, segments: p.segments.map((s:any)=>s.id===id?{...s, videoPrompt:{text: prompt, loading:false, visible:true}}:s)}));
      } catch(e) {
          setState((p:any)=>({...p, segments: p.segments.map((s:any)=>s.id===id?{...s, videoPrompt:{...s.videoPrompt, loading:false}}:s)}));
      }
  };

  const handleBulkPrompt = async () => {
      for (const seg of state.segments) {
          await handleGenPrompt(seg.id);
      }
  };

  const downloadAllImagesZip = async () => {
    if (typeof JSZip === 'undefined') {
      alert("Đang tải thư viện nén, vui lòng thử lại sau giây lát.");
      return;
    }
    const zip = new JSZip();
    let count = 0;
    for (let i = 0; i < state.segments.length; i++) {
      const seg = state.segments[i];
      if (seg.image?.url) {
        const base64Data = seg.image.url.split(',')[1];
        if (base64Data) {
          zip.file(`${String(i + 1).padStart(2, '0')}.png`, base64Data, { base64: true });
          count++;
        }
      }
    }
    if (count === 0) {
      alert("Không có ảnh nào để tải xuống.");
      return;
    }
    const content = await zip.generateAsync({ type: "blob" });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = `pov_images_${Date.now()}.zip`;
    link.click();
  };

  const downloadAllPromptsTxt = () => {
    const text = (state.segments || [])
      .map((s: any) => s.videoPrompt?.text || "")
      .filter((t: string) => t.trim().length > 0)
      .map((t: string) => t.replace(/\n/g, ' '))
      .join('\n');
    
    if (!text) {
      alert("Vui lòng tạo Video Prompt trước khi tải xuống.");
      return;
    }
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `prompts_pov_${Date.now()}.txt`;
    link.click();
  };

  const hasAnyMedia = state.segments.some((seg: any) => seg.image?.url || seg.videoPrompt?.text);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="bg-white rounded-[24px] p-8 border border-slate-200 shadow-sm mb-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-4 space-y-6">
                <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase mb-2">1a. Video gốc (Nguồn phân tích):</label>
                    <div 
                        onClick={() => videoInputRef.current?.click()} 
                        className="aspect-video border-2 border-dashed border-slate-200 rounded-xl flex items-center justify-center bg-slate-50 cursor-pointer overflow-hidden hover:border-orange-400 transition-all"
                    >
                        {state.videoPreviewUrl ? (
                            <video src={state.videoPreviewUrl} className="h-full w-full object-cover" controls={false} autoPlay muted loop />
                        ) : (
                            <div className="text-center">
                                <svg className="w-10 h-10 text-slate-300 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                <span className="text-[10px] font-black uppercase tracking-tighter">Tải Video</span>
                            </div>
                        )}
                    </div>
                    <input type="file" ref={videoInputRef} onChange={handleVideoUpload} className="hidden" accept="video/*" />
                </div>

                <div className="relative flex items-center py-2">
                    <div className="flex-grow border-t border-slate-100"></div>
                    <span className="flex-shrink mx-4 text-[10px] font-bold text-slate-300 uppercase tracking-widest">- HOẶC -</span>
                    <div className="flex-grow border-t border-slate-100"></div>
                </div>

                <div>
                    <div className="flex justify-between items-center mb-2">
                        <label className="block text-[10px] font-black text-slate-500 uppercase">1b. Nhập kịch bản gốc:</label>
                    </div>
                    <textarea 
                        value={state.originalScriptInput}
                        onChange={e => setState((p:any)=>({...p, originalScriptInput: e.target.value, videoFile: null, videoPreviewUrl: null}))}
                        placeholder="Paste nội dung truyện, tâm sự..."
                        className="w-full h-32 p-4 border border-slate-200 rounded-xl text-xs bg-slate-50 outline-none transition-all resize-none font-medium focus:bg-white focus:border-orange-500"
                    />
                </div>

                <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase mb-2">2. Ảnh khuôn mặt mẫu (Tùy chọn):</label>
                    <div 
                        onClick={() => faceInputRef.current?.click()} 
                        className="h-28 border-2 border-dashed border-slate-200 rounded-xl flex items-center justify-center bg-slate-50 cursor-pointer hover:bg-slate-100 hover:border-orange-400 transition-all overflow-hidden"
                    >
                        {state.facePreviewUrl ? (
                            <img src={state.facePreviewUrl} className="h-full object-contain" />
                        ) : (
                            <div className="flex items-center gap-2 text-slate-300">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                                <span className="text-[10px] font-black uppercase tracking-tighter">Tải ảnh mặt</span>
                            </div>
                        )}
                    </div>
                    <input type="file" ref={faceInputRef} onChange={handleFaceUpload} className="hidden" accept="image/*" />
                </div>
            </div>

            <div className="lg:col-span-8 space-y-6">
                <div className="flex justify-between items-end">
                    <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest">3. Phân tích nội dung:</label>
                    <button 
                        onClick={handleAnalyze} 
                        disabled={state.isAnalyzing || (!state.videoFile && !state.originalScriptInput.trim())} 
                        className="text-[10px] font-black px-4 py-2 bg-orange-50 text-orange-600 rounded-lg border border-orange-100 hover:bg-orange-100 disabled:opacity-50 transition-all uppercase tracking-widest"
                    >
                        {state.isAnalyzing ? "Đang phân tích..." : "Bắt đầu phân tích"}
                    </button>
                </div>
                <textarea 
                    value={state.analysis} 
                    onChange={e => setState((p:any)=>({...p, analysis: e.target.value}))}
                    className="w-full h-24 border border-slate-200 rounded-xl p-4 bg-slate-50 text-xs font-medium focus:bg-white focus:border-orange-500 outline-none transition-all resize-none" 
                    placeholder="Kết quả phân tích..." 
                />

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="space-y-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase px-1">Phong cách</label>
                        <select 
                            value={state.style} 
                            onChange={e => setState((p:any)=>({...p, style: e.target.value}))}
                            className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 text-xs font-bold outline-none focus:border-orange-500"
                        >
                            {STYLES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase px-1">Giới tính</label>
                        <select 
                            value={state.gender} 
                            onChange={e => setState((p:any)=>({...p, gender: e.target.value}))}
                            className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 text-xs font-bold outline-none focus:border-orange-500"
                        >
                            <option value="Nữ">Nữ</option>
                            <option value="Nam">Nam</option>
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase px-1">Vùng miền</label>
                        <select 
                            value={state.voice} 
                            onChange={e => setState((p:any)=>({...p, voice: e.target.value}))}
                            className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 text-xs font-bold outline-none focus:border-orange-500"
                        >
                            <option value="Miền Bắc">Miền Bắc</option>
                            <option value="Miền Nam">Miền Nam</option>
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase px-1">Thời lượng (Scenes)</label>
                        <select 
                            value={state.segmentCount} 
                            onChange={e => setState((p:any)=>({...p, segmentCount: parseInt(e.target.value)}))}
                            className="w-full p-3 border border-slate-200 rounded-xl bg-white focus:ring-2 focus:ring-orange-100 outline-none font-bold text-orange-600"
                        >
                            {SCENE_COUNT_OPTIONS.map(opt => (
                                <option key={opt.count} value={opt.count}>{opt.label}</option>
                            ))}
                        </select>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase px-1">Phong cách ảnh</label>
                        <div className="flex bg-slate-50 p-1 rounded-xl border border-slate-200">
                          <button 
                            onClick={() => setState((p:any)=>({...p, imageStyle: 'Realistic'}))}
                            className={`flex-1 py-2 text-[10px] font-black uppercase rounded-lg transition-all ${state.imageStyle === 'Realistic' ? 'bg-orange-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-600'}`}
                          >
                            Chân thực
                          </button>
                          <button 
                            onClick={() => setState((p:any)=>({...p, imageStyle: '3D'}))}
                            className={`flex-1 py-2 text-[10px] font-black uppercase rounded-lg transition-all ${state.imageStyle === '3D' ? 'bg-orange-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-600'}`}
                          >
                            3D Animation
                          </button>
                        </div>
                    </div>
                </div>

                <div className="space-y-4">
                    <div className="space-y-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase px-1">Mô tả nhân vật:</label>
                        <textarea 
                            value={state.characterDescription}
                            onChange={e => setState((p:any)=>({...p, characterDescription: e.target.value}))}
                            placeholder="Mô tả tuổi tác, trang phục, ngoại hình..."
                            className="w-full h-20 p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:border-orange-500 outline-none transition-all resize-none"
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase px-1">Lưu ý bối cảnh / cấm kỵ:</label>
                        <textarea 
                            value={state.contextNote}
                            onChange={e => setState((p:any)=>({...p, contextNote: e.target.value}))}
                            placeholder="Mô tả không gian, đồ vật cần tránh..."
                            className="w-full h-20 p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:border-orange-500 outline-none transition-all resize-none"
                        />
                    </div>
                </div>

                <button 
                    onClick={handleGenScript} 
                    disabled={state.isGeneratingScript || !state.analysis} 
                    className="w-full py-5 bg-orange-600 text-white font-black rounded-xl shadow-lg hover:bg-orange-700 transition-all flex items-center justify-center gap-3 group disabled:opacity-50 uppercase text-sm tracking-widest"
                >
                    {state.isGeneratingScript ? "Đang xử lý..." : "Tạo phiên bản POV"}
                    <svg className="w-5 h-5 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14H11V21L20 10H13Z" /></svg>
                </button>
            </div>
        </div>

        {(state.segments && state.segments.length > 0) && (
            <div className="space-y-10 pb-32">
                <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-sm">
                    <h3 className="text-sm font-black text-white uppercase tracking-tight">KẾT QUẢ CHIẾN DỊCH POV</h3>
                    <p className="text-[10px] font-bold text-orange-500 uppercase tracking-widest">
                      Đã tạo xong {state.segments.length} cảnh ({state.segments.length * 8}s) • {state.gender} • {state.voice} • Style: {state.imageStyle === 'Realistic' ? 'Chân thực' : '3D Animation'}
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
                    {state.segments.map((seg: any) => {
                        const charCount = seg.content?.length || 0;
                        const isOverLimit = charCount > 190;
                        return (
                            <div key={seg.id} className="bg-white rounded-[32px] border border-slate-200 shadow-sm overflow-hidden flex flex-col h-full hover:shadow-xl transition-all group">
                                <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Cảnh {seg.id}</span>
                                    {seg.image?.loading && <div className="w-4 h-4 border-2 border-orange-600 border-t-transparent rounded-full animate-spin"></div>}
                                </div>
                                
                                <div className="relative aspect-[9/16] bg-slate-100 group-hover:brightness-105 transition-all">
                                    {seg.image?.url ? (
                                        <img src={seg.image.url} className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center opacity-30">
                                            <span className="text-[10px] font-black uppercase tracking-widest leading-loose">Sẵn sàng tạo ảnh</span>
                                        </div>
                                    )}
                                </div>

                                <div className="p-5 flex flex-col flex-1 gap-4">
                                    <div className="space-y-1">
                                        <div className="flex justify-between items-center mb-1">
                                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Kịch bản POV:</label>
                                            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${isOverLimit ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-400'}`}>
                                                {charCount} / 190
                                            </span>
                                        </div>
                                        <textarea 
                                            value={seg.content} 
                                            onChange={e => setState((p:any)=>({...p, segments: p.segments.map((s:any)=>s.id===seg.id?{...s, content: e.target.value}:s)}))}
                                            className={`w-full h-24 p-3 text-xs font-bold text-slate-700 bg-slate-50 border rounded-xl outline-none resize-none transition-all leading-relaxed ${isOverLimit ? 'border-red-200 focus:border-red-400' : 'border-slate-100 focus:bg-white focus:border-orange-500'}`}
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Ghi chú sửa ảnh:</label>
                                        <textarea 
                                            value={seg.image?.regenNote || ''} 
                                            onChange={e => setState((p:any)=>({...p, segments: p.segments.map((s:any)=>s.id===seg.id?{...s, image:{...s.image, regenNote: e.target.value}}:s)}))}
                                            placeholder="VD: Đổi góc quay..."
                                            className="w-full h-12 p-3 text-[9px] font-medium border border-dashed border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-orange-500 outline-none resize-none transition-all"
                                        />
                                    </div>

                                    <div className="mt-auto flex gap-2">
                                        <button 
                                            onClick={() => handleGenImage(seg.id)} 
                                            disabled={seg.image?.loading}
                                            className="flex-1 py-3 bg-slate-900 text-white text-[9px] font-black rounded-xl hover:bg-black transition-all uppercase tracking-tighter"
                                        >
                                            {(seg.image && seg.image.url) ? "Tạo lại" : "Tạo Ảnh"}
                                        </button>
                                        <button 
                                            onClick={() => handleGenPrompt(seg.id)} 
                                            disabled={seg.videoPrompt?.loading}
                                            className="flex-1 py-3 bg-orange-50 text-orange-700 text-[9px] font-black rounded-xl border border-orange-100 hover:bg-orange-100 transition-all uppercase tracking-tighter"
                                        >
                                            Prompt
                                        </button>
                                    </div>
                                </div>

                                {(seg.videoPrompt && seg.videoPrompt.visible) && (
                                    <div className="p-4 bg-slate-900 border-t border-slate-800 animate-slideUp">
                                        <div className="flex justify-between items-center mb-2">
                                            <span className="text-[8px] text-orange-500 font-bold uppercase tracking-widest">VEO-3 Video Prompt</span>
                                            <button onClick={() => navigator.clipboard.writeText(seg.videoPrompt.text)} className="text-[8px] text-white font-black underline uppercase">Copy</button>
                                        </div>
                                        <div className="text-[9px] text-slate-300 line-clamp-3 leading-snug opacity-80 italic">"{seg.videoPrompt.text}"</div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                {/* Bulk Actions Section */}
                <div className="flex flex-col items-center gap-12 py-12">
                    <button 
                        onClick={handleBulkPrompt} 
                        className="px-12 py-5 bg-slate-900 text-white font-black rounded-2xl shadow-2xl hover:scale-105 active:scale-95 transition-all text-lg flex items-center gap-4 uppercase tracking-widest"
                    >
                        TỰ ĐỘNG VIẾT TẤT CẢ PROMPTS
                        <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M13 10V3L4 14H11V21L20 10H13Z" /></svg>
                    </button>

                    {hasAnyMedia && (
                        <div className="flex flex-col md:flex-row items-center justify-center gap-4 border-t border-slate-200 w-full pt-12">
                            <button 
                                onClick={downloadAllImagesZip}
                                className="w-full md:w-auto px-12 py-5 bg-slate-900 text-white font-black rounded-2xl shadow-xl hover:bg-black transition-all active:scale-[0.98] flex items-center justify-center gap-3 uppercase tracking-widest text-base"
                            >
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                                Tải toàn bộ ảnh (ZIP)
                            </button>
                            <button 
                                onClick={downloadAllPromptsTxt}
                                className="w-full md:w-auto px-12 py-5 bg-orange-600 text-white font-black rounded-2xl shadow-xl hover:bg-orange-700 transition-all active:scale-[0.98] flex items-center justify-center gap-3 uppercase tracking-widest text-base"
                            >
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1.01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                                Tải File Prompt (.txt)
                            </button>
                        </div>
                    )}
                </div>
            </div>
        )}
    </div>
  );
};

export default VideoPovModule;
