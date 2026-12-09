import React from 'react';
import ReactMarkdown from 'react-markdown';

/**
 * Safe, beautiful pastel-styled Markdown renderer.
 * Prevents arbitrary script execution while providing rich formatting for:
 * - Bold & Italic
 * - Headings (H1 to H6)
 * - Ordered & Unordered Lists
 * - Code blocks (syntax/pre) and inline code pills
 * - Blockquotes
 * - Paragraphs and Line Breaks
 */
export const MarkdownRenderer = ({ content, isUser = false }) => {
  if (!content) return null;

  return (
    <div
      className={`klaso-markdown-container ${isUser ? 'is-user-markdown' : 'is-ai-markdown'}`}
      style={{
        lineHeight: 1.6,
        fontSize: '0.88rem',
        wordBreak: 'break-word',
        color: isUser ? '#ffffff' : '#1e293b'
      }}
    >
      <ReactMarkdown
        components={{
          // Headings
          h1: ({ node, ...props }) => (
            <h3
              style={{
                fontSize: '1.15rem',
                fontWeight: 700,
                marginTop: '10px',
                marginBottom: '6px',
                color: isUser ? '#ffffff' : 'var(--text-main, #1e293b)',
                borderBottom: isUser ? '1px solid rgba(255,255,255,0.2)' : '1px solid var(--border-light, #e2e8f0)',
                paddingBottom: '4px'
              }}
              {...props}
            />
          ),
          h2: ({ node, ...props }) => (
            <h4
              style={{
                fontSize: '1.05rem',
                fontWeight: 700,
                marginTop: '8px',
                marginBottom: '5px',
                color: isUser ? '#ffffff' : 'var(--text-main, #1e293b)'
              }}
              {...props}
            />
          ),
          h3: ({ node, ...props }) => (
            <h5
              style={{
                fontSize: '0.96rem',
                fontWeight: 700,
                marginTop: '6px',
                marginBottom: '4px',
                color: isUser ? '#ffffff' : 'var(--text-main, #1e293b)'
              }}
              {...props}
            />
          ),
          h4: ({ node, ...props }) => (
            <h6
              style={{
                fontSize: '0.9rem',
                fontWeight: 600,
                marginTop: '4px',
                marginBottom: '2px',
                color: isUser ? '#ffffff' : 'var(--text-main, #1e293b)'
              }}
              {...props}
            />
          ),

          // Paragraphs
          p: ({ node, ...props }) => (
            <p
              style={{
                margin: '0 0 8px 0',
                lineHeight: 1.6
              }}
              {...props}
            />
          ),

          // Lists
          ul: ({ node, ...props }) => (
            <ul
              style={{
                margin: '4px 0 8px 0',
                paddingLeft: '22px',
                listStyleType: 'disc'
              }}
              {...props}
            />
          ),
          ol: ({ node, ...props }) => (
            <ol
              style={{
                margin: '4px 0 8px 0',
                paddingLeft: '22px',
                listStyleType: 'decimal'
              }}
              {...props}
            />
          ),
          li: ({ node, ...props }) => (
            <li
              style={{
                marginBottom: '4px',
                lineHeight: 1.55
              }}
              {...props}
            />
          ),

          // Text Emphasis
          strong: ({ node, ...props }) => (
            <strong
              style={{
                fontWeight: 700,
                color: isUser ? '#ffffff' : 'var(--text-main, #0f172a)'
              }}
              {...props}
            />
          ),
          em: ({ node, ...props }) => (
            <em
              style={{
                fontStyle: 'italic',
                opacity: 0.95
              }}
              {...props}
            />
          ),

          // Blockquotes
          blockquote: ({ node, ...props }) => (
            <blockquote
              style={{
                borderLeft: isUser ? '3px solid rgba(255,255,255,0.6)' : '3px solid var(--primary, #7c3aed)',
                paddingLeft: '12px',
                margin: '8px 0',
                fontStyle: 'italic',
                backgroundColor: isUser ? 'rgba(255,255,255,0.08)' : 'var(--pastel-lavender-bg, #f5f3ff)',
                borderRadius: '0 8px 8px 0',
                padding: '6px 12px'
              }}
              {...props}
            />
          ),

          // Code blocks & Inline code
          code: ({ node, inline, className, children, ...props }) => {
            return !inline ? (
              <pre
                style={{
                  background: isUser ? 'rgba(0, 0, 0, 0.25)' : '#1e293b',
                  color: isUser ? '#f8fafc' : '#f1f5f9',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  margin: '8px 0',
                  overflowX: 'auto',
                  fontSize: '0.82rem',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                  border: isUser ? '1px solid rgba(255,255,255,0.15)' : '1px solid #334155'
                }}
              >
                <code className={className} style={{ fontFamily: 'inherit' }} {...props}>
                  {children}
                </code>
              </pre>
            ) : (
              <code
                style={{
                  background: isUser ? 'rgba(255,255,255,0.22)' : 'var(--pastel-lavender-bg, #f5f3ff)',
                  color: isUser ? '#ffffff' : 'var(--pastel-lavender-text, #6d28d9)',
                  padding: '1px 6px',
                  borderRadius: '5px',
                  fontSize: '0.84em',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                  fontWeight: 600,
                  border: isUser ? '1px solid rgba(255,255,255,0.2)' : '1px solid var(--pastel-lavender-border, #ddd6fe)'
                }}
                {...props}
              >
                {children}
              </code>
            );
          },

          // Horizontal rule
          hr: ({ node, ...props }) => (
            <hr
              style={{
                border: 'none',
                borderTop: isUser ? '1px solid rgba(255,255,255,0.2)' : '1px solid var(--border-light, #e2e8f0)',
                margin: '10px 0'
              }}
              {...props}
            />
          )
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

