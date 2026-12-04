import React from 'react';
import { Film } from 'lucide-react';

export interface ClassicFilmArtworkSeed {
  title: string;
  year: number;
  industry: 'hollywood' | 'bollywood' | 'kollywood';
}

// Typographic fallback treatments for the launch screens only. These are not
// movie posters or catalog entries; real TMDB artwork replaces them when loaded.
export const SPLASH_CLASSIC_ARTWORK: ClassicFilmArtworkSeed[] = [
  { title: 'The Godfather', year: 1972, industry: 'hollywood' },
  { title: 'Sholay', year: 1975, industry: 'bollywood' },
  { title: 'Nayakan', year: 1987, industry: 'kollywood' },
  { title: 'The Dark Knight', year: 2008, industry: 'hollywood' },
  { title: '3 Idiots', year: 2009, industry: 'bollywood' },
  { title: 'Anbe Sivam', year: 2003, industry: 'kollywood' },
  { title: 'Interstellar', year: 2014, industry: 'hollywood' },
  { title: 'Mughal-E-Azam', year: 1960, industry: 'bollywood' },
  { title: 'Thalapathi', year: 1991, industry: 'kollywood' },
  { title: 'Pulp Fiction', year: 1994, industry: 'hollywood' },
  { title: 'Swades', year: 2004, industry: 'bollywood' },
  { title: 'Super Deluxe', year: 2019, industry: 'kollywood' },
];

export const SIGNIN_CLASSIC_ARTWORK: ClassicFilmArtworkSeed[] = [
  { title: 'Titanic', year: 1997, industry: 'hollywood' },
  { title: 'Dangal', year: 2016, industry: 'bollywood' },
  { title: 'Baasha', year: 1995, industry: 'kollywood' },
  { title: 'Jurassic Park', year: 1993, industry: 'hollywood' },
  { title: 'Dil Chahta Hai', year: 2001, industry: 'bollywood' },
  { title: 'Enthiran', year: 2010, industry: 'kollywood' },
  { title: 'The Matrix', year: 1999, industry: 'hollywood' },
  { title: 'Taare Zameen Par', year: 2007, industry: 'bollywood' },
  { title: 'Kaithi', year: 2019, industry: 'kollywood' },
  { title: 'Forrest Gump', year: 1994, industry: 'hollywood' },
  { title: 'Zindagi Na Milegi Dobara', year: 2011, industry: 'bollywood' },
  { title: 'Vada Chennai', year: 2018, industry: 'kollywood' },
];

const PALETTES = [
  'from-[#412b2c] via-[#17191e] to-[#10141c]',
  'from-[#4d3825] via-[#211b1a] to-[#10141c]',
  'from-[#263b3a] via-[#17191e] to-[#10141c]',
  'from-[#3d2c47] via-[#1d1a22] to-[#10141c]',
  'from-[#4b322d] via-[#201c1c] to-[#10141c]',
  'from-[#2e3d50] via-[#191c24] to-[#10141c]',
];

export const ClassicFilmArtwork: React.FC<{
  film: ClassicFilmArtworkSeed;
  index: number;
  className?: string;
  compact?: boolean;
}> = ({ film, index, className = '', compact = false }) => (
  <div
    aria-label={`${film.title}, ${film.year}`}
    className={`relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br ${PALETTES[index % PALETTES.length]} p-3 sm:p-4 ${className}`}
  >
    <div className="absolute -right-1/4 top-[17%] aspect-square w-[90%] rounded-full border border-[#D8B56D]/20" />
    <div className="absolute -right-[16%] top-[31%] aspect-square w-[70%] rounded-full border border-white/10" />
    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/10" />
    <div className={`relative flex items-center justify-between uppercase text-white/60 ${compact ? 'text-[6px] tracking-[0.08em]' : 'text-[8px] tracking-[0.2em] sm:text-[9px]'}`}>
      <span>{compact ? 'Classic film' : 'CineScope Classics'}</span>
      <Film className="h-3 w-3 text-[#D8B56D]/80" aria-hidden="true" />
    </div>
    <div className="relative">
      <p className={`mb-1 uppercase text-[#D8B56D] ${compact ? 'text-[6px] tracking-[0.05em]' : 'text-[8px] tracking-[0.18em] sm:text-[9px]'}`}>
        {compact ? `${film.industry.slice(0, 3)} · ${film.year}` : `${film.industry} · ${film.year}`}
      </p>
      <h2 className={`font-serif font-semibold leading-tight text-[#F5F1E9] [text-wrap:balance] ${compact ? 'text-[10px]' : 'text-sm sm:text-base'}`}>
        {film.title}
      </h2>
    </div>
  </div>
);
