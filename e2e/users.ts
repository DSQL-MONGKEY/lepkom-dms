export const E2E_PASSWORD = 'LepKomE2E123!';

export type E2eUser = {
  key: 'admin' | 'lead' | 'reviewer' | 'assistant';
  name: string;
  email: string;
  role: 'ADMIN' | 'STAFF' | 'ASSISTANT';
  label: string;
};

export const E2E_USERS: E2eUser[] = [
  {
    key: 'admin',
    name: 'Admin E2E',
    email: 'admin.e2e@lepkom.local',
    role: 'ADMIN',
    label: 'Admin (kelola modul, impor arsip)'
  },
  {
    key: 'lead',
    name: 'Lead E2E',
    email: 'lead.e2e@lepkom.local',
    role: 'STAFF',
    label: 'Staff / Lead workspace (buat workspace, publish, share)'
  },
  {
    key: 'reviewer',
    name: 'Reviewer E2E',
    email: 'reviewer.e2e@lepkom.local',
    role: 'STAFF',
    label: 'Staff / Reviewer (menyetujui submission)'
  },
  {
    key: 'assistant',
    name: 'Asisten E2E',
    email: 'asisten.e2e@lepkom.local',
    role: 'ASSISTANT',
    label: 'Asisten (mengerjakan item dan upload submission)'
  }
];

export function e2eUser(key: E2eUser['key']): E2eUser {
  const user = E2E_USERS.find((item) => item.key === key);
  if (!user) throw new Error(`E2E user tidak ditemukan: ${key}`);
  return user;
}
