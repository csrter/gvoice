import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const AppContext = createContext(null);

const api = typeof window !== 'undefined' ? window.api : null;

let toastId = 0;

export function AppProvider({ children }) {
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [route, setRoute] = useState({ name: 'dashboard', params: {} });
  const [engine, setEngine] = useState({
    running: false,
    login: 'idle',
    logs: [],
    progress: null,
    campaignId: null,
  });
  const timers = useRef(new Map());

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const notify = useCallback(
    (message, type = 'success', title) => {
      const id = ++toastId;
      setToasts((prev) => [...prev.slice(-4), { id, message, type, title }]);
      const timer = setTimeout(() => dismissToast(id), 4200);
      timers.current.set(id, timer);
      return id;
    },
    [dismissToast]
  );

  const navigate = useCallback((name, params = {}) => {
    setRoute({ name, params });
  }, []);

  useEffect(() => {
    let mounted = true;
    if (!api) {
      setLoading(false);
      return;
    }
    api
      .getState()
      .then((s) => {
        if (mounted) {
          setState(s);
          setLoading(false);
        }
      })
      .catch(() => setLoading(false));

    const offState = api.onState((s) => {
      if (mounted) setState(s);
    });

    const offEngine = api.onEngineEvent((ev) => {
      if (!mounted) return;
      setEngine((prev) => {
        const next = { ...prev };
        if (ev.type === 'log') {
          next.logs = [...prev.logs.slice(-249), { ...ev, id: `${ev.ts}-${Math.random()}` }];
        }
        if (ev.type === 'login') next.login = ev.state;
        if (ev.type === 'campaign') {
          next.running = ev.status === 'running';
          next.campaignId = ev.status === 'running' ? ev.campaignId : prev.campaignId;
        }
        if (ev.type === 'progress') next.progress = ev;
        if (ev.type === 'finished') {
          next.running = false;
          next.login = 'idle';
        }
        return next;
      });

      if (ev.type === 'log' && (ev.level === 'error' || ev.level === 'warn')) {
        notify(ev.message, ev.level === 'error' ? 'error' : 'warning');
      }
      if (ev.type === 'finished' && ev.status === 'completed') {
        notify(`Campaign completed — ${ev.sent} message${ev.sent === 1 ? '' : 's'} sent.`, 'success');
      }
    });

    return () => {
      mounted = false;
      offState && offState();
      offEngine && offEngine();
    };
  }, [notify]);

  // Clean up toast timers on unmount.
  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((t) => clearTimeout(t));
      map.clear();
    };
  }, []);

  const wrap = useCallback(
    (fn, { success, errorPrefix } = {}) =>
      async (...args) => {
        try {
          const result = await fn(...args);
          if (success) notify(success, 'success');
          return result;
        } catch (err) {
          notify(`${errorPrefix || 'Something went wrong'}: ${err.message || err}`, 'error');
          throw err;
        }
      },
    [notify]
  );

  const actions = useMemo(() => {
    if (!api) return {};
    return {
      saveSettings: (patch) => api.saveSettings(patch),
      addLeads: (leads, source) => api.addLeads(leads, source),
      updateLead: (id, patch) => api.updateLead(id, patch),
      deleteLeads: (ids) => api.deleteLeads(ids),
      exportLeads: () => api.exportLeads(),
      saveTemplate: (tpl) => api.saveTemplate(tpl),
      deleteTemplate: (id) => api.deleteTemplate(id),
      createCampaign: (input) => api.createCampaign(input),
      updateCampaign: (id, patch) => api.updateCampaign(id, patch),
      deleteCampaign: (id) => api.deleteCampaign(id),
      startCampaign: async (id) => {
        setEngine((prev) => ({ ...prev, running: true, logs: [], progress: null, campaignId: id }));
        const res = await api.startCampaign(id);
        if (!res || !res.ok) {
          setEngine((prev) => ({ ...prev, running: false, progress: null }));
        }
        return res;
      },
      pauseCampaign: () => api.pauseCampaign(),
      resumeCampaign: () => api.resumeCampaign(),
      stopCampaign: () => api.stopCampaign(),
      markReplied: (campaignId, recipientId, replied) => api.markReplied(campaignId, recipientId, replied),
      simulateReplies: (campaignId, rate) => api.simulateReplies(campaignId, rate),
      exportCampaign: (id) => api.exportCampaign(id),
      importFile: () => api.importFile(),
      clearData: (scope) => api.clearData(scope),
      openExternal: (url) => api.openExternal(url),
      openDataFolder: () => api.openDataFolder(),
      info: () => api.info(),
      refresh: async () => {
        const s = await api.getState();
        setState(s);
      },
    };
  }, [wrap]);

  const value = {
    state,
    loading,
    ready: !!state,
    toasts,
    notify,
    dismissToast,
    route,
    navigate,
    engine,
    actions,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
