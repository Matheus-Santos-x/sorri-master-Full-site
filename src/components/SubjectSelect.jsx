import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

// Seletor de assunto com a cara do site (no lugar da lista nativa do navegador).
// Padrão "select-only combobox" do WAI-ARIA: botão + lista; funciona com toque, mouse,
// teclado (setas, Home/End, Enter/Espaço, Esc, primeira letra) e leitor de tela.
export function SubjectSelect({ id, label, options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(Math.max(0, options.indexOf(value)));
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();
  const labelId = `${id}-label`;

  const openList = () => {
    setActive(Math.max(0, options.indexOf(value)));
    setOpen(true);
  };

  const choose = (index) => {
    onChange(options[index]);
    setOpen(false);
    buttonRef.current?.focus();
  };

  // Fecha ao tocar/clicar fora
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  // Mantém a opção ativa visível dentro da lista
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.children[active];
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active]);

  const onKeyDown = (event) => {
    const last = options.length - 1;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        openList();
      }
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActive((i) => Math.min(last, i + 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActive((i) => Math.max(0, i - 1));
        break;
      case 'Home':
        event.preventDefault();
        setActive(0);
        break;
      case 'End':
        event.preventDefault();
        setActive(last);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        choose(active);
        break;
      case 'Escape':
        event.preventDefault();
        setOpen(false);
        break;
      case 'Tab':
        setOpen(false);
        break;
      default:
        if (event.key.length === 1) {
          const key = event.key.toLowerCase();
          const start = (active + 1) % options.length;
          for (let k = 0; k < options.length; k++) {
            const idx = (start + k) % options.length;
            if (options[idx].toLowerCase().startsWith(key)) {
              setActive(idx);
              break;
            }
          }
        }
    }
  };

  return (
    <div className={`subject-select${open ? ' is-open' : ''}`} ref={rootRef}>
      <span id={labelId} className="subject-select-label">
        {label}
      </span>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        className="subject-select-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={labelId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
      >
        <span className="subject-select-value">{value}</span>
        <ChevronDown size={18} aria-hidden="true" className="subject-select-chevron" />
      </button>

      <ul ref={listRef} id={listId} role="listbox" aria-labelledby={labelId} className="subject-select-list">
        {options.map((item, index) => {
          const selected = item === value;
          return (
            <li
              key={item}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={selected}
              className={`subject-select-option${index === active ? ' is-active' : ''}${selected ? ' is-selected' : ''}`}
              onPointerEnter={() => setActive(index)}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => choose(index)}
            >
              <span>{item}</span>
              <Check size={16} aria-hidden="true" className="subject-select-check" />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
