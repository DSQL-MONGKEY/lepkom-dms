import type { Icons } from '@/components/icons';
import type { GlobalRole } from '@/generated/prisma/enums';

export interface NavAccess {
  roles?: GlobalRole[];
}

export interface NavItem {
  title: string;
  url: string;
  icon?: keyof typeof Icons;
  access?: NavAccess;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}
