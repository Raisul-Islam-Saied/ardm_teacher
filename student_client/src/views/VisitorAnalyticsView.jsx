import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CalendarDays,
  Copy,
  Globe2,
  Plus,
  RefreshCw,
  Trash2,
  Wifi,
  X
} from 'lucide-react';
import { analyticsApi } from '../services/studentApiService';
import { API_BASE_URL, extractApiErrorMessage } from '../services/axiosClient';

const bn = (value) => new Intl.NumberFormat('bn-BD').format(Number(value || 0));
const getPublicApiBase = () => {
  try {
    const apiUrl = new URL(API_BASE_URL);
    if (apiUrl.protocol !== 'https:' || /^(localhost|127\.0\.0\.1)$/i.test(apiUrl.hostname)) return '';
    return apiUrl.href.replace(/\/api\/v1\/?$/, '').replace(/\/$/, '');
  } catch {
    return '';
  }
};

export default function VisitorAnalyticsView({ currentUser, showToast, onBack }) {
  const [stats, setStats] = useState({ totals: {}, websites: [], recent: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedId, setSelectedId] = useState('all');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', url: '' });
  const [scriptSite, setScriptSite] = useState(null);
  const isAdmin = ['Admin', 'SuperAdmin'].includes(currentUser?.role);

  const loadStats = async (quiet = false) => {
    if (!quiet) setLoading(true);
    else setRefreshing(true);
    try {
      const data = await analyticsApi.getStats();
      setStats(data);
    } catch (error) {
      showToast?.(extractApiErrorMessage(error, 'ভিজিটর তথ্য লোড করা যায়নি।'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    loadStats();
    const timer = window.setInterval(() => loadStats(true), 15000);
    return () => window.clearInterval(timer);
  }, [isAdmin]);

  const selectedWebsite = useMemo(
    () => selectedId === 'all' ? null : stats.websites.find((item) => item._id === selectedId),
    [selectedId, stats.websites]
  );

  const totals = selectedWebsite
    ? {
        live: selectedWebsite.live,
        today: selectedWebsite.today,
        week: selectedWebsite.week,
        month: selectedWebsite.month,
        year: selectedWebsite.year,
        all: selectedWebsite.all
      }
    : stats.totals;

  const recent = selectedWebsite
    ? stats.recent.filter((item) => String(item.website?._id || item.website) === selectedId)
    : stats.recent;

  const createWebsite = async (event) => {
    event.prevent?.();
    if (!form.name.trim() || !form.url.trim()) {
      showToast?.('সাইটের নাম এবং URL দিন।', 'error');
      return;
    }
    try {
      const website = await analyticsApi.createWebsite(form);
      setForm({ name: '', url: '' });
      setIsAddOpen(false);
      setScriptSite(website);
      await loadStats(true);
      showToast?.('সাইট যোগ হয়েছে। এখন নিচের ট্র্যাকিং কোডটি ওয়েবসাইটে লাগান।', 'success');
    } catch (error) {
      showToast?.(extractApiErrorMessage(error, 'সাইট যোগ করা যায়নি।'), 'error');
    }
  };

  const deleteWebsite = async (website) => {
    if (!window.confirm(`"${website.name}" এবং এই সাইটের সব লগ মুছে ফেলবেন?`)) return;
    try {
      await analyticsApi.deleteWebsite(website._id);
      if (selectedId === website._id) setSelectedId('all');
      await loadStats(true);
      showToast?.('সাইট এবং লগ মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      showToast?.(extractApiErrorMessage(error, 'সাইট মুছতে সমস্যা হয়েছে।'), 'error');
    }
  };

  const clearLogs = async (website = null) => {
    const message = website
      ? `"${website.name}"-এর সব ভিজিটর লগ মুছবেন?`
      : 'সব সাইটের ভিজিটর লগ মুছবেন?';
    if (!window.confirm(message)) return;
    try {
      website ? await analyticsApi.clearWebsiteLogs(website._id) : await analyticsApi.clearAllLogs();
      await loadStats(true);
      showToast?.('লগ সফলভাবে মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      showToast?.(extractApiErrorMessage(error, 'লগ মুছতে সমস্যা হয়েছে।'), 'error');
    }
  };

  const trackingScript = (website) => {
    const base = getPublicApiBase();
    if (!base) return '';
    return `<script>
(function () {
  var api = "${base}/api/v1/analytics";
  var vid = localStorage.getItem("ardm_visitor_id");
  var sid = sessionStorage.getItem("ardm_session_id");
  var newId = function () {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return String(Date.now()) + "-" + Math.random().toString(36).slice(2);
  };
  if (!vid) { vid = newId(); localStorage.setItem("ardm_visitor_id", vid); }
  if (!sid) { sid = newId(); sessionStorage.setItem("ardm_session_id", sid); }
  var getUrl = function (endpoint) {
    var query = "?websiteKey=" + encodeURIComponent("${website.key}")
      + "&visitorId=" + encodeURIComponent(vid)
      + "&sessionId=" + encodeURIComponent(sid)
      + "&path=" + encodeURIComponent(location.pathname + location.search)
      + "&referrer=" + encodeURIComponent(document.referrer);
    return api + "/" + endpoint + query;
  };
  var send = function (endpoint) {
    fetch(getUrl(endpoint), { mode: "no-cors", keepalive: true, cache: "no-store" }).catch(function () {});
  };
  send("track");
  setInterval(function () {
    send("heartbeat");
  }, 10000);
  window.addEventListener("pagehide", function () {
    var leaveUrl = getUrl("leave");
    if (navigator.sendBeacon) navigator.sendBeacon(leaveUrl);
    else fetch(leaveUrl, { method: "POST", mode: "no-cors", keepalive: true }).catch(function () {});
  });
})();
</script>`;
  };

  const copyScript = async () => {
    if (!scriptSite) return;
    const script = trackingScript(scriptSite);
    if (!script) {
      showToast?.('প্রোডাকশনের HTTPS backend URL সেট করা নেই। localhost URL দিয়ে tracking code তৈরি হবে না।', 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(script);
      showToast?.('ট্র্যাকিং কোড কপি হয়েছে।', 'success');
    } catch {
      showToast?.('কপি করা যায়নি। কোডটি ম্যানুয়ালি সিলেক্ট করুন।', 'error');
    }
  };

  if (!isAdmin) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="text-center rounded-3xl border border-red-100 bg-white p-8 shadow-sm">
          <X className="mx-auto mb-3 text-red-500" />
          <p className="font-black text-slate-800">এই পেজটি শুধু অ্যাডমিনের জন্য</p>
        </div>
      </div>
    );
  }

  const cards = [
    { label: 'লাইভ ভিজিটর', value: totals?.live, icon: Wifi, tone: 'emerald' },
    { label: 'আজকের ভিজিটর', value: totals?.today, icon: Activity, tone: 'blue' },
    { label: 'সপ্তাহ', value: totals?.week, icon: BarChart3, tone: 'violet' },
    { label: 'মাস', value: totals?.month, icon: CalendarDays, tone: 'amber' },
    { label: 'বছর', value: totals?.year, icon: Globe2, tone: 'indigo' },
    { label: 'সর্বমোট', value: totals?.all, icon: BarChart3, tone: 'slate' }
  ];

  return (
    <div className="min-h-screen bg-[#F4F7FB] px-3 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <button type="button" onClick={onBack} className="mb-2 text-xs font-bold text-slate-500 hover:text-slate-800">← পোর্টালে ফিরুন</button>
            <h1 className="text-xl font-black text-[#060D1F] sm:text-2xl">ওয়েবসাইট ভিজিটর অ্যানালিটিক্স</h1>
            <p className="mt-1 text-xs font-semibold text-slate-500">লাইভ, আজ, সপ্তাহ, মাস, বছর ও সর্বমোট ভিজিটর</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => loadStats(true)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-black text-slate-700">
              <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} /> রিফ্রেশ
            </button>
            <button type="button" onClick={() => setIsAddOpen(true)} className="inline-flex items-center gap-2 rounded-xl bg-[#060D1F] px-4 py-2.5 text-xs font-black text-white">
              <Plus size={15} /> সাইট যোগ করুন
            </button>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setSelectedId('all')} className={`rounded-xl px-4 py-2 text-xs font-black ${selectedId === 'all' ? 'bg-[#060D1F] text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>সব সাইট</button>
          {stats.websites.map((website) => (
            <button key={website._id} type="button" onClick={() => setSelectedId(website._id)} className={`rounded-xl px-4 py-2 text-xs font-black ${selectedId === website._id ? 'bg-[#060D1F] text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>{website.name}</button>
          ))}
          <button type="button" onClick={() => clearLogs()} className="ml-auto inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-black text-red-600">
            <Trash2 size={14} /> সব লগ মুছুন
          </button>
        </div>

        {loading ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center text-sm font-bold text-slate-400">ডাটা লোড হচ্ছে...</div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {cards.map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.label} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-[11px] font-black text-slate-500">{card.label}</span>
                      <Icon size={17} className="text-slate-400" />
                    </div>
                    <p className="text-2xl font-black text-[#060D1F]">{bn(card.value)}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="border-b border-slate-100 px-4 py-3">
                  <h2 className="text-sm font-black text-slate-800">সাইট তালিকা</h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {stats.websites.length === 0 ? (
                    <div className="p-8 text-center text-sm font-bold text-slate-400">কোনো সাইট যুক্ত নেই</div>
                  ) : stats.websites.map((website) => (
                    <div key={website._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <button type="button" onClick={() => setSelectedId(website._id)} className="min-w-[180px] flex-1 text-left">
                        <p className="text-sm font-black text-slate-800">{website.name}</p>
                        <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-400">{website.url}</p>
                      </button>
                      <div className="flex items-center gap-4 text-center">
                        <div><p className="text-[10px] text-slate-400">লাইভ</p><p className="text-sm font-black text-emerald-600">{bn(website.live)}</p></div>
                        <div><p className="text-[10px] text-slate-400">আজ</p><p className="text-sm font-black">{bn(website.today)}</p></div>
                        <div><p className="text-[10px] text-slate-400">পেজ ভিউ</p><p className="text-sm font-black">{bn(website.pageViews)}</p></div>
                      </div>
                      <button type="button" onClick={() => setScriptSite(website)} className="rounded-lg border border-slate-200 px-2.5 py-2 text-[11px] font-black text-slate-600">কোড</button>
                      <button type="button" onClick={() => clearLogs(website)} className="rounded-lg border border-amber-200 p-2 text-amber-600" title="এই সাইটের লগ মুছুন"><Trash2 size={14} /></button>
                      <button type="button" onClick={() => deleteWebsite(website)} className="rounded-lg border border-red-200 p-2 text-red-600" title="সাইট ডিলিট করুন"><Trash2 size={14} /></button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="border-b border-slate-100 px-4 py-3"><h2 className="text-sm font-black text-slate-800">সাম্প্রতিক ভিজিট</h2></div>
                <div className="max-h-[340px] divide-y divide-slate-100 overflow-auto">
                  {recent.length === 0 ? (
                    <div className="p-8 text-center text-sm font-bold text-slate-400">কোনো ভিজিট নেই</div>
                  ) : recent.map((item) => (
                    <div key={item._id} className="px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-black text-slate-700">{item.website?.name || 'Unknown'}</p>
                        <span className="shrink-0 text-[10px] font-bold text-slate-400">{bn(item.pageViews)} ভিউ</span>
                      </div>
                      <p className="mt-1 truncate text-[10px] text-slate-500">{item.path || '/'}</p>
                      <p className="mt-1 text-[10px] text-slate-400">{item.device} · {item.browser} · {new Date(item.lastSeenAt).toLocaleString('bn-BD')}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {isAddOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4">
          <form onSubmit={createWebsite} className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between"><h2 className="font-black text-slate-800">নতুন ওয়েবসাইট</h2><button type="button" onClick={() => setIsAddOpen(false)}><X size={18} /></button></div>
            <label className="block text-xs font-black text-slate-600">সাইটের নাম</label>
            <input value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-slate-400" placeholder="যেমন: স্কুল ওয়েবসাইট" />
            <label className="mt-3 block text-xs font-black text-slate-600">ওয়েবসাইট URL</label>
            <input value={form.url} onChange={(event) => setForm((prev) => ({ ...prev, url: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-slate-400" placeholder="https://example.com" />
            <button type="submit" className="mt-4 w-full rounded-xl bg-[#060D1F] py-3 text-sm font-black text-white">যোগ করুন</button>
          </form>
        </div>
      )}

      {scriptSite && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between"><div><h2 className="font-black text-slate-800">{scriptSite.name}-এর ট্র্যাকিং কোড</h2><p className="text-[11px] text-slate-400">এই কোডটি ওয়েবসাইটের &lt;/head&gt; বা &lt;/body&gt; আগে বসান</p></div><button type="button" onClick={() => setScriptSite(null)}><X size={18} /></button></div>
            {getPublicApiBase() ? (
              <>
                <textarea readOnly value={trackingScript(scriptSite)} className="h-52 w-full rounded-xl border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] text-emerald-300" onFocus={(event) => event.target.select()} />
                <button type="button" onClick={copyScript} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#060D1F] py-3 text-sm font-black text-white"><Copy size={16} /> কোড কপি করুন</button>
              </>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                Tracking code দেওয়া যাচ্ছে না, কারণ backend URL এখন <code>localhost</code> বা relative URL। Frontend production environment-এ <code>VITE_API_BASE_URL</code>-কে আপনার publicly reachable HTTPS backend URL দিয়ে সেট করে পুনরায় deploy করুন। তারপর এই সাইটের জন্য নতুন কোড তৈরি করুন।
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
