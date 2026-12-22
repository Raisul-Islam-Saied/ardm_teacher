import { Check, Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CONFIG } from '../config/systemConfig';

export const ID_CARD_DESIGN_TEMPLATES = [
  {
    id: 'classic',
    label: 'Classic',
    labelBn: 'ক্লাসিক',
    description: 'বর্তমান অফিশিয়াল ডিজাইন',
  },
  {
    id: 'solid-black',
    label: 'Solid Black',
    labelBn: 'সোলিড ব্ল্যাক',
    description: 'Pure white background + solid black',
  },
  {
    id: 'emerald',
    label: 'Emerald Green',
    labelBn: 'এমারাল্ড গ্রিন',
    description: 'Pure white background + emerald green',
  },
  {
    id: 'royal-navy',
    label: 'Royal Navy Blue',
    labelBn: 'রয়াল নেভি ব্লু',
    description: 'Pure white background + premium navy blue',
  },
  {
    id: 'premium-green',
    label: 'Premium Green',
    labelBn: 'প্রিমিয়াম গ্রিন',
    description: 'Pure white background + premium deep green',
  },
  {
    id: 'premium-pink',
    label: 'Premium Pink',
    labelBn: 'প্রিমিয়াম পিংক',
    description: 'Pure white background + premium rose pink',
  },
  {
    id: 'rose-gradient',
    label: 'Rose Gradient',
    labelBn: 'রোজ গ্রেডিয়েন্ট',
    description: 'Pink gradient palette + elegant white surfaces',
  },
  {
    id: 'rose-solid',
    label: 'Rose Solid',
    labelBn: 'রোজ সোলিড',
    description: 'Dense rose red across the full card',
  },
  {
    id: 'rose-gradient-soft',
    label: 'Rose Gradient Soft',
    labelBn: 'রোজ গ্রেডিয়েন্ট সফট',
    description: 'Rose header #ED1252 + soft background #FCC0D2',
  },
];

const IdCardDesignModal = ({ isOpen, onClose, onPrint, student }) => {
  const [selectedDesign, setSelectedDesign] = useState(ID_CARD_DESIGN_TEMPLATES[0]?.id || 'classic');
  const [curveEnabled, setCurveEnabled] = useState(true);

  useEffect(() => {
    if (!isOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleEscape = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const printSelected = () => {
    onPrint(selectedDesign, curveEnabled);
  };

  return (
    <div
      className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ background: 'rgba(6,13,31,0.72)', backdropFilter: 'blur(10px)' }}
      role="dialog"
      aria-modal="true"
      aria-label="ID Card design selector"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[92vh] sm:max-h-[88vh] rounded-t-[28px] sm:rounded-[28px] overflow-hidden bg-white shadow-2xl flex flex-col">
        <div className="shrink-0 px-4 sm:px-7 py-4 sm:py-5 bg-[#060D1F] text-white flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#D4A843]">ID Card Print Studio</p>
            <h2 className="mt-1 text-lg font-black">ডিজাইন সিলেক্ট করুন</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/10 hover:bg-white/20 transition"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto dv-no-scrollbar p-3 sm:p-6">
          <div className="mb-3 flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div>
              <p className="text-xs font-black text-slate-800">নিচের কার্ভ</p>
              <p className="text-[10px] font-semibold text-slate-400">Front card bottom decoration</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={curveEnabled}
              onClick={() => setCurveEnabled((value) => !value)}
              className="relative h-7 w-12 shrink-0 rounded-full transition"
              style={{ background: curveEnabled ? '#4F46E5' : '#CBD5E1' }}
            >
              <span
                className="absolute top-1 h-5 w-5 rounded-full bg-white shadow-md transition-transform"
                style={{ left: curveEnabled ? '24px' : '4px' }}
              />
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
            {ID_CARD_DESIGN_TEMPLATES.map((template) => {
              const selected = template.id === selectedDesign;
              const solidBlack = template.id === 'solid-black';
              const emerald = template.id === 'emerald';
              const royalNavy = template.id === 'royal-navy';
              const premiumGreen = template.id === 'premium-green';
              const premiumPink = template.id === 'premium-pink';
              const roseGradient = template.id === 'rose-gradient';
              const roseSolid = template.id === 'rose-solid';
              const roseGradientSoft = template.id === 'rose-gradient-soft';
              const anyRose = roseGradient || roseSolid || roseGradientSoft;
              const primaryColor = solidBlack
                ? '#000000'
                : emerald
                  ? '#0F766E'
                  : royalNavy
                    ? '#163A70'
                    : premiumGreen
                      ? '#064E3B'
                      : premiumPink
                        ? '#9F1239'
                        : roseGradient
                          ? '#EC0A4A'
                          : roseGradientSoft
                            ? '#ED1252'
                          : roseSolid
                            ? '#ED1252'
                            : '#163E73';
              return (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => setSelectedDesign(template.id)}
                  className="min-w-0 text-left rounded-[18px] sm:rounded-[22px] p-2 sm:p-3 transition active:scale-[0.99]"
                  style={{
                    border: selected ? '2px solid #4F46E5' : '1px solid #E2E8F0',
                    background: selected ? '#EEF2FF' : '#FFFFFF',
                    boxShadow: selected ? '0 12px 32px rgba(79,70,229,0.12)' : '0 4px 18px rgba(15,23,42,0.05)',
                  }}
                >
                  <div
                    className="relative w-full max-w-[170px] mx-auto aspect-[17/27] rounded-[12px] sm:rounded-[16px] overflow-hidden"
                    style={{
                      background: roseGradientSoft ? '#FCC0D2' : (solidBlack || emerald || royalNavy || premiumGreen || premiumPink || anyRose) ? '#FFFFFF' : '#E5EDF8',
                      border: anyRose ? '1px solid #F3A6C1' : (solidBlack || emerald || royalNavy || premiumGreen || premiumPink) ? '1px solid #D1D5DB' : '1px solid #B4C7E0'
                    }}
                  >
                    <div
                      className="absolute inset-x-0 top-0 h-[24%] flex flex-col items-center justify-center text-white"
                      style={{
                        background: solidBlack
                          ? '#000000'
                          : emerald
                            ? '#0F766E'
                            : royalNavy
                              ? '#163A70'
                              : premiumGreen
                                ? '#064E3B'
                                : premiumPink
                                  ? '#9F1239'
                                  : roseGradient
                                    ? 'linear-gradient(135deg,#C4003A 0%,#EC0A4A 32%,#F54A86 62%,#F8A4C4 82%,#FDF2F7 100%)'
                                    : roseGradientSoft
                                      ? '#ED1252'
                                      : roseSolid
                                        ? '#ED1252'
                                        : 'linear-gradient(to bottom,#12315C,#245AA5)',
                        borderRadius: '0 0 50% 50% / 0 0 22px 22px',
                      }}
                    >
                      <span className="px-1 text-[7px] sm:text-[9px] font-black uppercase truncate max-w-full">{CONFIG.APP_NAME}</span>
                      <span className="text-[5px] sm:text-[6px] opacity-80">Sarafbhata, Rangunia, Chattogram</span>
                    </div>
                    <div className="absolute left-1/2 top-[21%] -translate-x-1/2 w-[27%] aspect-square rounded-[7px] border-2 border-white bg-slate-200 shadow-md overflow-hidden">
                      {student?.ImageURL ? (
                        <img src={student.ImageURL} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-black">Photo</div>
                      )}
                    </div>
                    <div className="absolute left-0 right-0 bottom-[9%] text-center">
                      <p className="text-[8px] sm:text-[10px] font-black text-slate-900 truncate px-2">{student?.StudentNameEn || 'Student Name'}</p>
                      <p className="text-[6px] sm:text-[8px] font-bold text-slate-600 mt-0.5 truncate px-2">{student?.StudentNameBn || 'শিক্ষার্থীর নাম'}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-white text-[6px] sm:text-[7px] font-bold" style={{ background: primaryColor }}>
                        ID: {student?.ID || '0000000000'}
                      </span>
                    </div>
                    {curveEnabled && (
                      <div
                        className="absolute inset-x-0 bottom-0 h-[8%]"
                        style={{
                          background: primaryColor,
                          clipPath: 'polygon(0 45%, 18% 38%, 34% 62%, 52% 70%, 70% 48%, 84% 62%, 100% 74%, 100% 100%, 0 100%)',
                        }}
                      />
                    )}
                    {selected && (
                      <span className="absolute right-2 top-2 w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-lg">
                        <Check size={14} strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <div className="mt-2 sm:mt-3 flex items-center justify-between gap-1 px-1">
                    <div>
                      <p className="text-xs sm:text-sm font-black text-slate-800 truncate">{template.labelBn}</p>
                      <p className="hidden sm:block text-[10px] font-semibold text-slate-400 truncate">{template.description}</p>
                    </div>
                    {selected && <span className="text-[10px] font-black text-indigo-600">SELECTED</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        <div className="shrink-0 px-3 sm:px-6 py-3 sm:py-4 border-t border-slate-100 bg-white">
          <button
            type="button"
            onClick={printSelected}
            className="w-full min-h-12 py-3 sm:py-3.5 rounded-2xl bg-[#060D1F] text-[#F7E09A] font-black text-sm flex items-center justify-center gap-2 shadow-lg active:scale-[0.99] transition"
          >
            <Printer size={17} />
            নির্বাচিত ডিজাইন প্রিন্ট করুন
          </button>
        </div>
      </div>
    </div>
  );
};

export default IdCardDesignModal;
