"use client";

import React, { useState, useRef, useEffect } from "react";
import { Pencil, Check, X } from "lucide-react";
import { sanitizeFileBaseName, stripFileExtension } from "@/lib/file-naming";

interface InlineRenameProps {
  value: string;
  extension?: string;
  onRename: (newBaseName: string) => void | Promise<void>;
  prefixIcon?: React.ReactNode;
  size?: "xs" | "sm";
  className?: string;
  textClassName?: string;
  title?: string;
}

export default function InlineRename({
  value,
  extension = "",
  onRename,
  prefixIcon,
  size = "xs",
  className = "",
  textClassName = "",
  title = "Double-click or click pencil to rename",
}: InlineRenameProps) {
  const baseValue = stripFileExtension(value || "");
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(baseValue);
  const [isSaving, setIsSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const startEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraft(stripFileExtension(value || ""));
    setIsEditing(true);
  };

  const cancelEdit = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setDraft(stripFileExtension(value || ""));
    setIsEditing(false);
  };

  const commitEdit = async (e?: React.SyntheticEvent) => {
    e?.stopPropagation();
    const cleaned = sanitizeFileBaseName(draft, baseValue || "untitled");
    if (!cleaned || cleaned === baseValue) {
      setIsEditing(false);
      return;
    }
    setIsSaving(true);
    try {
      await onRename(cleaned);
    } finally {
      setIsSaving(false);
      setIsEditing(false);
    }
  };

  if (isEditing) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex items-center gap-1 min-w-0 flex-1 ${className}`}
      >
        <input
          ref={inputRef}
          type="text"
          value={draft}
          disabled={isSaving}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitEdit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              cancelEdit();
            }
          }}
          className={`min-w-0 flex-1 rounded-md border border-amber-400 bg-white dark:bg-[#181e28] px-2 font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-400 ${
            size === "sm" ? "py-1 text-xs" : "py-0.5 text-[11px]"
          }`}
          placeholder="file-name"
        />
        {extension && (
          <span className="text-[10px] font-mono text-slate-400 shrink-0">
            {extension}
          </span>
        )}
        <button
          type="button"
          onClick={commitEdit}
          disabled={isSaving}
          className="p-1 rounded-md bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 cursor-pointer shrink-0"
          title="Save name"
        >
          <Check className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={cancelEdit}
          disabled={isSaving}
          className="p-1 rounded-md bg-slate-100 dark:bg-[#1e2633] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
          title="Cancel"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <div
      className={`group/rename flex items-center gap-1.5 min-w-0 ${className}`}
      title={title}
    >
      {prefixIcon && <span className="shrink-0">{prefixIcon}</span>}
      <span
        onDoubleClick={startEdit}
        className={`truncate font-mono font-bold text-slate-900 dark:text-white cursor-text ${
          size === "sm" ? "text-xs" : "text-[11.5px]"
        } ${textClassName}`}
      >
        {baseValue}
        {extension && (
          <span className="font-normal text-slate-400">{extension}</span>
        )}
      </span>
      <button
        type="button"
        onClick={startEdit}
        className="p-0.5 rounded text-slate-400 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-500/15 transition-colors cursor-pointer shrink-0"
        title="Rename file"
        aria-label="Rename file"
      >
        <Pencil className="w-3 h-3" />
      </button>
    </div>
  );
}
