import { useState, useEffect, useRef, useCallback } from 'react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Plus, Check } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';

interface CatalogEntry {
  id: string;
  canonicalName: string;
  aliases: string[];
  foodGroup: string | null;
}

interface IngredientAutocompleteProps {
  value: string;
  canonicalId?: string;
  onChange: (name: string, canonicalId?: string, foodGroup?: string) => void;
  placeholder?: string;
  className?: string;
  'data-testid'?: string;
}

export default function IngredientAutocomplete({
  value,
  canonicalId,
  onChange,
  placeholder = 'Ej. Pollo',
  className = '',
  ...props
}: IngredientAutocompleteProps) {
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState<CatalogEntry[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const search = useCallback(async (q: string) => {
    if (q.length < 2) {
      setResults([]);
      setIsOpen(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest('GET', `/api/ingredients/search?q=${encodeURIComponent(q)}`);
      const data: CatalogEntry[] = await res.json();
      setResults(data);
      const exactMatch = data.some(d => d.canonicalName.toLowerCase() === q.toLowerCase());
      setShowCreate(!exactMatch && q.length >= 2);
      setIsOpen(true);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleInputChange = (val: string) => {
    setQuery(val);
    onChange(val, undefined);

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(val), 250);
  };

  const handleSelect = (entry: CatalogEntry) => {
    setQuery(entry.canonicalName);
    onChange(entry.canonicalName, entry.id, entry.foodGroup || undefined);
    setIsOpen(false);
    setResults([]);
  };

  const handleCreateNew = () => {
    onChange(query, undefined);
    setIsOpen(false);
    setResults([]);
  };

  const isLinked = !!canonicalId;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Input
          value={query}
          onChange={e => handleInputChange(e.target.value)}
          onFocus={() => { if (query.length >= 2) search(query); }}
          placeholder={placeholder}
          className={`${className} ${isLinked ? 'pr-7' : ''}`}
          data-testid={props['data-testid']}
        />
        {isLinked && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2">
            <Check size={14} className="text-primary" />
          </div>
        )}
      </div>

      {isOpen && (results.length > 0 || showCreate) && (
        <div className="absolute z-50 w-full mt-1 bg-card border border-border rounded-lg shadow-lg max-h-48 overflow-y-auto">
          {results.map(entry => (
            <button
              key={entry.id}
              type="button"
              className="w-full text-left px-3 py-2 hover:bg-muted/50 flex items-center justify-between gap-2 text-sm transition-colors"
              onClick={() => handleSelect(entry)}
              data-testid={`autocomplete-option-${entry.id}`}
            >
              <div className="min-w-0">
                <span className="text-white font-medium">{entry.canonicalName}</span>
                {entry.aliases && entry.aliases.length > 0 && (
                  <span className="text-muted-foreground text-xs ml-2">
                    ({entry.aliases.slice(0, 2).join(', ')})
                  </span>
                )}
              </div>
              {entry.foodGroup && (
                <Badge className="text-[9px] bg-muted text-muted-foreground border-none shrink-0">
                  {entry.foodGroup}
                </Badge>
              )}
            </button>
          ))}

          {showCreate && (
            <button
              type="button"
              className="w-full text-left px-3 py-2 hover:bg-primary/10 flex items-center gap-2 text-sm border-t border-border transition-colors"
              onClick={handleCreateNew}
              data-testid="autocomplete-create-new"
            >
              <Plus size={14} className="text-primary" />
              <span className="text-primary">Crear "{query}" como nuevo ingrediente</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
