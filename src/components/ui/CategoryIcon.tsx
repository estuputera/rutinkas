import React from 'react';
import {
  Briefcase,
  Car,
  Coffee,
  Gift,
  HeartPulse,
  Home,
  Laptop,
  Server,
  ShoppingBag,
  Sparkles,
  Tag,
  TrendingUp,
  Users,
  Utensils,
} from 'lucide-react';

export function getCategoryIcon(nameOrId?: string): React.ComponentType<{ className?: string }> {
  const key = (nameOrId ?? '').toLowerCase();
  if (key.includes('makan') || key.includes('kopi') || key.includes('kuliner')) return Utensils;
  if (key.includes('transport') || key.includes('bensin') || key.includes('ojek')) return Car;
  if (key.includes('rumah') || key.includes('tagihan') || key.includes('listrik') || key.includes('utilitas')) return Home;
  if (key.includes('belanja') || key.includes('shopping')) return ShoppingBag;
  if (key.includes('hiburan') || key.includes('gaya')) return Coffee;
  if (key.includes('kesehatan') || key.includes('obat') || key.includes('medis')) return HeartPulse;
  if (key.includes('gaji') || key.includes('tetap')) return TrendingUp;
  if (key.includes('bonus') || key.includes('cashback') || key.includes('reward')) return Gift;
  if (key.includes('saas') || key.includes('software') || key.includes('langganan') || key.includes('laptop')) return Laptop;
  if (key.includes('server') || key.includes('hosting') || key.includes('domain') || key.includes('cloud')) return Server;
  if (key.includes('vendor') || key.includes('subkon') || key.includes('freelance')) return Users;
  if (key.includes('klien') || key.includes('meeting') || key.includes('akomodasi')) return Briefcase;
  if (key.includes('proyek') || key.includes('retainer') || key.includes('konsul')) return Sparkles;
  return Tag;
}

interface CategoryBadgeIconProps {
  name?: string;
  color?: string;
  size?: 'sm' | 'md';
}

export function CategoryBadgeIcon({ name, color = '#64748b', size = 'md' }: CategoryBadgeIconProps) {
  const Icon = getCategoryIcon(name);
  const dim = size === 'sm' ? 'h-7 w-7 rounded-lg' : 'h-9 w-9 rounded-xl';
  const iconDim = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  return (
    <div
      className={`flex shrink-0 items-center justify-center ${dim}`}
      style={{
        backgroundColor: `${color}1A`,
        color,
      }}
    >
      <Icon className={iconDim} />
    </div>
  );
}
