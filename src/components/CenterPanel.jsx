import React from 'react';

function CenterPanel({
  panelData,
  onPanelChange,
  onSaveMemo,
  savingMemo,
}) {
  return (
    <div
      className="center-panel"
      data-interactive="true"
      style={{
        position: 'absolute',
        left: panelData.layout.x,
        top: panelData.layout.y,
        width: panelData.layout.w,
        height: panelData.layout.h,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-start',
        boxSizing: 'border-box',
      }}
    >
      <div className="panel-count-box" style={{ marginBottom: '12px' }}>
        <div className="panel-count-row">
          <span className="panel-count-label">AM Count</span>
          <span className="panel-count-value">{panelData.amSummary}</span>
        </div>

        <div className="panel-count-row">
          <span className="panel-count-label">PM Count</span>
          <span className="panel-count-value">{panelData.pmSummary}</span>
        </div>
      </div>

      <div
        className="panel-section-title memo-title"
        style={{ marginTop: '10px', marginBottom: '6px' }}
      >
        Memo
      </div>

      {savingMemo && (
        <div
          data-interactive="true"
          style={{
            fontSize: '12px',
            color: '#1d4ed8',
            marginBottom: '6px',
            lineHeight: 1.3,
          }}
        >
          메모 저장 중입니다. 잠시만 기다려주세요.
        </div>
      )}

      <textarea
        data-interactive="true"
        className="panel-memo-textarea"
        value={panelData.memo}
        onChange={(e) => onPanelChange('memo', e.target.value)}
        placeholder="버스 전체 메모를 입력하세요."
        style={{
          flex: 1,
          minHeight: '110px',
          marginBottom: '6px',
          resize: 'none',
          boxSizing: 'border-box',
        }}
      />

      <button
        data-interactive="true"
        type="button"
        className="panel-save-button"
        onClick={onSaveMemo}
        disabled={savingMemo}
        style={{
          marginTop: '0',
          marginBottom: '0',
          flexShrink: 0,
          opacity: savingMemo ? 0.7 : 1,
          cursor: savingMemo ? 'default' : 'pointer',
        }}
      >
        {savingMemo ? 'Saving Memo...' : 'Save Memo'}
      </button>
    </div>
  );
}

export default CenterPanel;