import type { NavGroup } from '@/types';

export const navGroups: NavGroup[] = [
  {
    label: 'Ruang Kerja',
    items: [
      {
        title: 'Ringkasan',
        url: '/dashboard',
        icon: 'dashboard'
      },
      {
        title: 'Modul Kursus',
        url: '/dashboard/modules',
        icon: 'library'
      },
      {
        title: 'Merge Request',
        url: '/dashboard/workspaces',
        icon: 'gitPullRequest'
      }
    ]
  },
  {
    label: 'Administrasi',
    items: [
      {
        title: 'Pengguna',
        url: '/dashboard/users',
        icon: 'teams',
        access: { roles: ['ADMIN'] }
      },
      {
        title: 'Jejak Audit',
        url: '/dashboard/audit',
        icon: 'history',
        access: { roles: ['ADMIN', 'STAFF'] }
      }
    ]
  },
  {
    label: 'Akun',
    items: [
      {
        title: 'Profil & Keamanan',
        url: '/dashboard/settings',
        icon: 'settings'
      }
    ]
  }
];
