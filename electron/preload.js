'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);

contextBridge.exposeInMainWorld('api', {
  getState: () => invoke('state:get'),
  saveSettings: (patch) => invoke('settings:save', patch),

  addLeads: (leads, source) => invoke('leads:add', { leads, source }),
  updateLead: (id, patch) => invoke('leads:update', { id, patch }),
  deleteLeads: (ids) => invoke('leads:delete', ids),
  exportLeads: () => invoke('leads:export'),

  saveTemplate: (tpl) => invoke('templates:save', tpl),
  deleteTemplate: (id) => invoke('templates:delete', id),

  createCampaign: (input) => invoke('campaign:create', input),
  updateCampaign: (id, patch) => invoke('campaign:update', { id, patch }),
  deleteCampaign: (id) => invoke('campaign:delete', id),
  startCampaign: (id) => invoke('campaign:start', id),
  pauseCampaign: () => invoke('campaign:pause'),
  resumeCampaign: () => invoke('campaign:resume'),
  stopCampaign: () => invoke('campaign:stop'),
  markReplied: (campaignId, recipientId, replied) =>
    invoke('campaign:markReplied', { campaignId, recipientId, replied }),
  simulateReplies: (campaignId, rate) => invoke('campaign:simulateReplies', { campaignId, rate }),
  exportCampaign: (id) => invoke('campaign:export', id),

  importFile: () => invoke('dialog:import'),
  clearData: (scope) => invoke('data:clear', scope),
  openExternal: (url) => invoke('app:openExternal', url),
  openDataFolder: () => invoke('app:openDataFolder'),
  info: () => invoke('app:info'),

  onState: (cb) => {
    const listener = (_e, state) => cb(state);
    ipcRenderer.on('state:changed', listener);
    return () => ipcRenderer.removeListener('state:changed', listener);
  },
  onEngineEvent: (cb) => {
    const listener = (_e, event) => cb(event);
    ipcRenderer.on('engine:event', listener);
    return () => ipcRenderer.removeListener('engine:event', listener);
  },
});
