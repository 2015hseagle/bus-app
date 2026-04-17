import React from 'react';

function SeatBox({
  seat,
  layout,
  isMoveSource,
  isMoveTarget,
  moveMode,
  onSeatClick,
  onNameClick,
}) {
  const colorMap = {
    Yellow: '#FFF2CC',
    Peach: '#FFE5CC',
    Pink: '#FFD6E0',
    Beige: '#F5E6CC',
    Mint: '#D5F5E3',
    Sky: '#D9EAF7',
    Lavender: '#EADCF8',
    LightBlue: '#D6EAF8',
    LightGreen: '#D5F5E3',
    LightPurple: '#E8DAEF',
    LightOrange: '#FAD7A0',
    LightGray: '#E5E7E9',
    SoftRed: '#FFB3B3',
    SoftBlue: '#B5E3FF',
    SoftGreen: '#C8E6C9',
  };

  const resolvedColor =
    colorMap[seat.color] ||
    colorMap[seat.stopColor] ||
    seat.color ||
    seat.stopColor ||
    '#d9d9d9';

  const saveStatus = seat.saveStatus || 'idle';
  const saveStatusLabel = seat.saveStatusLabel || '';

  const isSaving = saveStatus === 'saving';
  const isSuccess = saveStatus === 'success';
  const isError = saveStatus === 'error';

  const seatStyle = {
    position: 'absolute',
    left: layout.x,
    top: layout.y,
    width: layout.w,
    height: layout.h,
    backgroundColor: resolvedColor,
    overflow: 'hidden',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    border: isError ? '2px solid #dc2626' : isSuccess ? '2px solid #16a34a' : undefined,
    boxShadow: isSaving
      ? '0 0 0 2px rgba(37, 99, 235, 0.35)'
      : isError
        ? '0 0 0 2px rgba(220, 38, 38, 0.18)'
        : isSuccess
          ? '0 0 0 2px rgba(22, 163, 74, 0.18)'
          : undefined,
  };

  const classNames = [
    'seat-box',
    isMoveSource ? 'move-source' : '',
    isMoveTarget ? 'move-target' : '',
    moveMode ? 'move-mode' : '',
    isSaving ? 'seat-saving' : '',
    isSuccess ? 'seat-success' : '',
    isError ? 'seat-error' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const displayName = seat.studentName || '';
  const displayGrade = seat.grade || '';

  const statusIcon = isSaving ? '⏳' : isSuccess ? '✔' : isError ? '❌' : '';
  const statusTitle = saveStatusLabel || '';

  return (
    <div
      className={classNames}
      style={seatStyle}
      onClick={() => onSeatClick(seat)}
    >
      {(isSaving || isSuccess || isError) && (
        <div
          data-interactive="true"
          title={statusTitle}
          style={{
            position: 'absolute',
            top: 2,
            right: 2,
            zIndex: 3,
            minWidth: '18px',
            height: '18px',
            padding: '0 3px',
            borderRadius: '999px',
            background: isSaving ? '#dbeafe' : isSuccess ? '#dcfce7' : '#fee2e2',
            color: isSaving ? '#1d4ed8' : isSuccess ? '#166534' : '#b91c1c',
            fontSize: '11px',
            fontWeight: 700,
            lineHeight: '18px',
            textAlign: 'center',
            boxSizing: 'border-box',
            border: '1px solid rgba(0,0,0,0.08)',
            pointerEvents: 'none',
          }}
        >
          {statusIcon}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '0 2px',
          boxSizing: 'border-box',
          flex: '0 0 auto',
        }}
      >
        <div className="seat-no">{seat.seatNo}</div>

        <div
          className="seat-grade-text"
          style={{
            color: '#000000',
            fontSize: '10px',
            fontWeight: '600',
            lineHeight: '1',
            maxWidth: '32px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            textAlign: 'right',
            paddingRight: isSaving || isSuccess || isError ? '18px' : 0,
          }}
          title={displayGrade}
        >
          {displayGrade}
        </div>
      </div>

      <div
        className="seat-name"
        data-interactive="true"
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.stopPropagation();
          onNameClick(seat);
        }}
        title={`${displayName} ${displayGrade}`.trim() || `좌석 ${seat.seatNo}`}
        style={{
          color: '#000000',
          overflow: 'hidden',
          boxSizing: 'border-box',
          flex: '1 1 auto',
          minHeight: 0,
          cursor: 'pointer',
          padding: '1px 2px 0 2px',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'center',
        }}
      >
        <div
          className="seat-name-text"
          style={{
            color: '#000000',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            wordBreak: 'break-word',
            overflowWrap: 'anywhere',
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            lineHeight: '1.1',
            maxHeight: '3.3em',
            width: '100%',
            minHeight: '1.2em',
          }}
        >
          {displayName || '\u00A0'}
        </div>
      </div>

      <div
        className="seat-status"
        data-interactive="true"
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
        style={{
          flex: '0 0 auto',
        }}
      >
        <button
          type="button"
          className={`seat-badge am ${seat.amBoarded ? 'active' : ''}`}
          data-interactive="true"
          disabled={isSaving}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (isSaving) return;
            onSeatClick({ ...seat, type: 'AM' });
          }}
          title={
            isSaving
              ? (saveStatusLabel || '저장 중입니다. 잠시만 기다려주세요.')
              : (isError && seat.lastFailedType === 'AM'
                  ? (saveStatusLabel || 'AM 저장 실패')
                  : 'AM')
          }
          style={{
            opacity: isSaving ? 0.6 : 1,
            cursor: isSaving ? 'not-allowed' : 'pointer',
          }}
        >
          AM
        </button>

        <button
          type="button"
          className={`seat-badge pm ${seat.pmBoarded ? 'active' : ''}`}
          data-interactive="true"
          disabled={isSaving}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (isSaving) return;
            onSeatClick({ ...seat, type: 'PM' });
          }}
          title={
            isSaving
              ? (saveStatusLabel || '저장 중입니다. 잠시만 기다려주세요.')
              : (isError && seat.lastFailedType === 'PM'
                  ? (saveStatusLabel || 'PM 저장 실패')
                  : 'PM')
          }
          style={{
            opacity: isSaving ? 0.6 : 1,
            cursor: isSaving ? 'not-allowed' : 'pointer',
          }}
        >
          PM
        </button>
      </div>
    </div>
  );
}

export default SeatBox;