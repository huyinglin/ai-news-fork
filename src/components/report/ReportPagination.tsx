/**
 * Report Pagination Component
 * SignalRank Dark Theme - Emerald Accent
 */

'use client';

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

interface PaginationInfo {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface ReportPaginationProps {
  pagination: PaginationInfo;
  onPageChange: (page: number) => void;
}

export function ReportPagination({ pagination, onPageChange }: ReportPaginationProps) {
  const { page, total, totalPages } = pagination;

  if (totalPages <= 1) {
    return null;
  }

  // Calculate visible page numbers
  const getPageNumbers = () => {
    const pages: (number | 'ellipsis')[] = [];
    const maxVisiblePages = 5;

    if (totalPages <= maxVisiblePages + 2) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      pages.push(1);

      if (page > 3) {
        pages.push('ellipsis');
      }

      const start = Math.max(2, page - 1);
      const end = Math.min(totalPages - 1, page + 1);

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      if (page < totalPages - 2) {
        pages.push('ellipsis');
      }

      pages.push(totalPages);
    }

    return pages;
  };

  const pageNumbers = getPageNumbers();

  return (
    <div className="flex items-center justify-between">
      <p className="text-sm" style={{ color: '#71717a' }}>
        共{' '}
        <span className="font-medium" style={{ color: '#fafafa' }}>
          {total}
        </span>{' '}
        条记录
      </p>

      <div className="flex items-center gap-1">
        {/* First page */}
        <button
          onClick={() => onPageChange(1)}
          disabled={page === 1}
          className="flex size-8 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          style={{ color: '#a1a1aa' }}
          title="第一页"
          onMouseEnter={(e) => {
            if (page !== 1) {
              e.currentTarget.style.background = '#1a1a1a';
              e.currentTarget.style.color = '#fafafa';
            }
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#a1a1aa';
          }}
        >
          <ChevronsLeft className="size-4" />
        </button>

        {/* Previous page */}
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page === 1}
          className="flex size-8 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          style={{ color: '#a1a1aa' }}
          title="上一页"
          onMouseEnter={(e) => {
            if (page !== 1) {
              e.currentTarget.style.background = '#1a1a1a';
              e.currentTarget.style.color = '#fafafa';
            }
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#a1a1aa';
          }}
        >
          <ChevronLeft className="size-4" />
        </button>

        {/* Page numbers */}
        {pageNumbers.map((pageNum, index) =>
          pageNum === 'ellipsis' ? (
            <span key={`ellipsis-${index}`} className="px-2" style={{ color: '#52525b' }}>
              ...
            </span>
          ) : (
            <button
              key={pageNum}
              onClick={() => onPageChange(pageNum)}
              className="flex size-8 items-center justify-center rounded-lg text-sm font-medium transition-colors"
              style={{
                background: pageNum === page ? 'rgba(16, 185, 129, 0.15)' : 'transparent',
                border:
                  pageNum === page ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid transparent',
                color: pageNum === page ? '#10b981' : '#a1a1aa',
              }}
              onMouseEnter={(e) => {
                if (pageNum !== page) {
                  e.currentTarget.style.background = '#1a1a1a';
                  e.currentTarget.style.color = '#fafafa';
                }
              }}
              onMouseLeave={(e) => {
                if (pageNum !== page) {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = '#a1a1aa';
                }
              }}
            >
              {pageNum}
            </button>
          )
        )}

        {/* Next page */}
        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page === totalPages}
          className="flex size-8 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          style={{ color: '#a1a1aa' }}
          title="下一页"
          onMouseEnter={(e) => {
            if (page !== totalPages) {
              e.currentTarget.style.background = '#1a1a1a';
              e.currentTarget.style.color = '#fafafa';
            }
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#a1a1aa';
          }}
        >
          <ChevronRight className="size-4" />
        </button>

        {/* Last page */}
        <button
          onClick={() => onPageChange(totalPages)}
          disabled={page === totalPages}
          className="flex size-8 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          style={{ color: '#a1a1aa' }}
          title="最后一页"
          onMouseEnter={(e) => {
            if (page !== totalPages) {
              e.currentTarget.style.background = '#1a1a1a';
              e.currentTarget.style.color = '#fafafa';
            }
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#a1a1aa';
          }}
        >
          <ChevronsRight className="size-4" />
        </button>
      </div>
    </div>
  );
}
