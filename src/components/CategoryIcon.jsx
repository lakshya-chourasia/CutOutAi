import React from 'react';
import {
  Image,
  FileText,
  Table2,
  Code2,
  Type,
  Palette,
  FolderArchive,
  Wrench,
  Briefcase,
  Share2,
  ShieldCheck,
  Music,
} from 'lucide-react';

const ICON_MAP = {
  images: Image,
  pdf: FileText,
  data: Table2,
  developer: Code2,
  text: Type,
  design: Palette,
  files: FolderArchive,
  utilities: Wrench,
  business: Briefcase,
  social: Share2,
  security: ShieldCheck,
  media: Music,
};

export default function CategoryIcon({ categoryId, size = 16, className = '' }) {
  const Icon = ICON_MAP[categoryId] || Wrench;
  return <Icon size={size} className={className} />;
}
