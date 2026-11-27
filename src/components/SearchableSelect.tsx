import {
  Children,
  Fragment,
  isValidElement,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { ChangeEvent, ReactNode, SelectHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

type Option = { value: string; label: string; disabled?: boolean };
function optionsFrom(children: ReactNode): Option[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ value?: string; children?: ReactNode; disabled?: boolean }>(child))
      return [];
    if (child.type === Fragment) return optionsFrom(child.props.children);
    const label = Children.toArray(child.props.children).join('').trim();
    return [{ value: String(child.props.value ?? label), label, disabled: child.props.disabled }];
  });
}
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Shared searchable picker; retains native select values and FormData semantics. */
export function SearchableSelect({
  children,
  value,
  defaultValue,
  onChange,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  const native = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [placement, setPlacement] = useState({ left: 0, top: 0, width: 0, height: 280 });
  useLayoutEffect(() => {
    if (!open) return;
    const viewport = window.visualViewport;
    const position = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const viewportHeight = viewport?.height ?? window.innerHeight;
      const viewportWidth = viewport?.width ?? window.innerWidth;
      const below = viewportTop + viewportHeight - rect.bottom - 14;
      const above = rect.top - viewportTop - 14;
      const upwards = below < 240 && above > below;
      const height = Math.max(0, Math.min(280, upwards ? above : below));
      const width = Math.max(0, Math.min(Math.max(rect.width, 280), viewportWidth - 24));
      setPlacement({
        left: Math.max(
          viewportLeft + 12,
          Math.min(rect.left, viewportLeft + viewportWidth - width - 12),
        ),
        top: Math.max(
          viewportTop + 8,
          Math.min(
            upwards ? rect.top - height - 6 : rect.bottom + 6,
            viewportTop + viewportHeight - height - 8,
          ),
        ),
        width,
        height,
      });
    };
    position();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
    };
  }, [open]);
  const options = optionsFrom(children);
  const [internal, setInternal] = useState(String(defaultValue ?? options[0]?.value ?? ''));
  const selected = String(value ?? internal);
  const filtered = options.filter((option) => normalize(option.label).includes(normalize(query)));
  const choose = (option: Option) => {
    if (option.disabled) return;
    setInternal(option.value);
    if (native.current) {
      native.current.value = option.value;
      onChange?.({
        target: native.current,
        currentTarget: native.current,
      } as ChangeEvent<HTMLSelectElement>);
    }
    setOpen(false);
    trigger.current?.focus();
  };
  return (
    <div
      className="select-picker"
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (
          !event.currentTarget.contains(next) &&
          !document.getElementById(`${id}-menu`)?.contains(next)
        )
          setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
        if (open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
          event.preventDefault();
          const next = Math.max(
            0,
            Math.min(filtered.length - 1, cursor + (event.key === 'ArrowDown' ? 1 : -1)),
          );
          setCursor(next);
          document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
        }
        if (open && event.key === 'Enter') {
          event.preventDefault();
          if (filtered[cursor]) choose(filtered[cursor]);
        }
      }}
    >
      <button
        ref={trigger}
        id={props.id}
        type="button"
        className="select-picker-trigger"
        disabled={props.disabled}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-haspopup="listbox"
        aria-label={props['aria-label']}
        aria-required={props.required}
        onClick={() => {
          setOpen(!open);
          setQuery('');
          setCursor(0);
        }}
      >
        <span>{options.find((option) => option.value === selected)?.label || 'Selecione'}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <select
        hidden
        {...props}
        id={undefined}
        ref={native}
        value={selected}
        onChange={onChange}
        tabIndex={-1}
        className="select-picker-native"
        aria-hidden="true"
        onInvalid={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}
      >
        {children}
      </select>
      {open &&
        createPortal(
          <div
            id={`${id}-menu`}
            className="select-picker-menu"
            style={{
              left: placement.left,
              top: placement.top,
              width: placement.width,
              maxHeight: placement.height,
            }}
          >
            <div className="select-picker-search">
              <Search size={17} aria-hidden="true" />
              <input
                autoFocus
                value={query}
                placeholder="Digite para pesquisar…"
                aria-label="Pesquisar opções"
                aria-controls={`${id}-list`}
                aria-activedescendant={filtered[cursor] ? `${id}-${cursor}` : undefined}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCursor(0);
                }}
              />
            </div>
            <div
              id={`${id}-list`}
              role="listbox"
              aria-label="Opções disponíveis"
              className="select-picker-options"
              style={{ maxHeight: Math.max(0, placement.height - 60) }}
            >
              {filtered.map((option, index) => (
                <button
                  type="button"
                  role="option"
                  id={`${id}-${index}`}
                  key={option.value}
                  aria-selected={selected === option.value}
                  disabled={option.disabled}
                  className={index === cursor ? 'highlighted' : ''}
                  onMouseEnter={() => setCursor(index)}
                  onFocus={() => setCursor(index)}
                  onClick={() => choose(option)}
                >
                  <span>{option.label}</span>
                  {selected === option.value && <Check size={17} aria-hidden="true" />}
                </button>
              ))}
              {!filtered.length && <p role="status">Nenhum resultado encontrado.</p>}
            </div>
          </div>,
          trigger.current?.closest('dialog') ?? document.body,
        )}
    </div>
  );
}
