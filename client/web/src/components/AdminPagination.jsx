import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Unified, sleek pagination bar for all Admin list/table pages.
 * Displays item range + Previous / Page Numbers / Next buttons.
 */
export default function AdminPagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize = 6,
  itemLabel = 'items',
  onPageChange
}) {
  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const safePage = Math.min(safeTotalPages, Math.max(1, Number(currentPage) || 1));

  if (safeTotalPages <= 1) return null;

  const startItem = totalItems > 0 ? (safePage - 1) * pageSize + 1 : 0;
  const endItem = totalItems > 0 ? Math.min(safePage * pageSize, totalItems) : 0;

  // Build compact page number list (with ellipsis for large counts)
  const pageNumbers = [];
  for (let p = 1; p <= safeTotalPages; p++) {
    if (
      p === 1 ||
      p === safeTotalPages ||
      (p >= safePage - 1 && p <= safePage + 1)
    ) {
      pageNumbers.push(p);
    } else if (pageNumbers[pageNumbers.length - 1] !== '...') {
      pageNumbers.push('...');
    }
  }

  return (
    <div className="admin-pager-bar" role="navigation" aria-label="Table pagination">
      <span className="admin-pager-info">
        {typeof totalItems === 'number' && totalItems > 0
          ? `Showing ${startItem}–${endItem} of ${totalItems} ${itemLabel}`
          : `Page ${safePage} of ${safeTotalPages}`}
      </span>

      <div className="admin-pager-controls">
        <button
          type="button"
          className="admin-pager-btn"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
        >
          <ChevronLeft size={14} />
          <span>Previous</span>
        </button>

        <div className="admin-pager-nums">
          {pageNumbers.map((num, idx) =>
            num === '...' ? (
              <span key={`dots-${idx}`} className="admin-pager-dots">…</span>
            ) : (
              <button
                key={num}
                type="button"
                className={`admin-pager-num ${safePage === num ? 'active' : ''}`}
                onClick={() => onPageChange(num)}
                aria-current={safePage === num ? 'page' : undefined}
              >
                {num}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          className="admin-pager-btn"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange(Math.min(safeTotalPages, safePage + 1))}
        >
          <span>Next</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
