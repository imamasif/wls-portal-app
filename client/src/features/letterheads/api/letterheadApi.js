import axios from 'axios';

const API_BASE = '/api/letterheads';

function buildHeaders(userRole = 'SUPER_USER', userEmail = '') {
  const headers = { 'x-user-role': userRole };
  const email = (userEmail || '').trim();
  if (email) headers['x-user-email'] = email;
  return headers;
}

export const letterheadApi = {
  async generateLetterhead({ file, template, includeBismillah, includeWatermark, customDate, userRole = 'SUPER_USER' }) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('template', template);
    formData.append('includeBismillah', Boolean(includeBismillah));
    formData.append('includeWatermark', Boolean(includeWatermark));
    if (customDate) formData.append('customDate', customDate);
    formData.append('userRole', userRole);

    const res = await axios.post(`${API_BASE}/generate`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        'x-user-role': userRole,
      },
    });
    return res.data;
  },

  async customizeDocument({ file, baseType, elements, options, userRole = 'SUPER_USER' }) {
    const formData = new FormData();
    if (file) formData.append('file', file);
    formData.append('baseType', baseType || 'blank');
    formData.append('elements', JSON.stringify(elements || []));
    formData.append('options', JSON.stringify(options || {}));
    formData.append('userRole', userRole);

    const res = await axios.post(`${API_BASE}/customize`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        'x-user-role': userRole,
      },
    });
    return res.data;
  },

  async mergeTwoFiles({ templateFile, contentFile, userRole = 'SUPER_USER' }) {
    const formData = new FormData();
    formData.append('templateFile', templateFile);
    formData.append('contentFile', contentFile);
    formData.append('userRole', userRole);

    const res = await axios.post(`${API_BASE}/merge-two-files`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        'x-user-role': userRole,
      },
    });
    return res.data;
  },

  // Board Meeting Minutes API (sends both x-user-role and x-user-email so all director signatories can view & sign)
  async getMeetingMinutes(userRole = 'SUPER_USER', userEmail = '') {
    const email = (userEmail || '').trim();
    const res = await axios.get(`${API_BASE}/meeting-minutes`, {
      params: email ? { userEmail: email } : undefined,
      headers: buildHeaders(userRole, email),
    });
    return res.data;
  },

  async resetDefaultMeetingMinutes(userRole = 'SUPER_USER') {
    const res = await axios.post(`${API_BASE}/meeting-minutes/reset-default`, {}, {
      headers: { 'x-user-role': userRole },
    });
    return res.data;
  },

  async signMeetingMinute({ id, signatoryId, signatureDataUrl, signDate, signTime, userRole = 'SUPER_USER', userEmail = '' }) {
    const email = (userEmail || '').trim();
    const res = await axios.post(
      `${API_BASE}/meeting-minutes/${id}/sign`,
      { signatoryId, signatureDataUrl, signDate, signTime, userEmail: email },
      { headers: buildHeaders(userRole, email) }
    );
    return res.data;
  },

  async updateMeetingMinutes({ id, data, userRole = 'SUPER_USER' }) {
    const res = await axios.put(`${API_BASE}/meeting-minutes/${id}`, data, {
      headers: { 'x-user-role': userRole },
    });
    return res.data;
  },

  async finalizeAndDispatchMeetingMinutes({ id, userRole = 'SUPER_USER' }) {
    const res = await axios.post(
      `${API_BASE}/meeting-minutes/${id}/finalize`,
      {},
      { headers: { 'x-user-role': userRole } }
    );
    return res.data;
  },

  async getPortalUsers(userRole = 'SUPER_USER') {
    const res = await axios.get(`${API_BASE}/portal-users`, {
      headers: { 'x-user-role': userRole },
    });
    return res.data;
  },

  getDownloadUrl(docId, type, fileName) {
    const query = fileName ? `?name=${encodeURIComponent(fileName)}` : '';
    return `${API_BASE}/download/${docId}/${type}${query}`;
  },

  getPreviewUrl(docId) {
    return `${API_BASE}/preview/${docId}`;
  },
};
