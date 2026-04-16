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
    SoftBlue: '#B3E5FF',
    SoftGreen: '#C8E6C9',
  };

  const resolvedColor =
    colorMap[seat.color] ||
    colorMap[seat.stopColor] ||
    seat.color ||
    seat.stopColor ||
    '#d9d9d9';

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
  };

  const classNames = [
    'seat-box',
    isMoveSource ? 'move-source' : '',
    isMoveTarget ? 'move-target' : '',
    moveMode ? 'move-mode' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const displayName = seat.studentName || '';
  const displayGrade = seat.grade || '';

  return (
    <div
      className={classNames}
      style={seatStyle}
      onClick={() => onSeatClick(seat)}
    >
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
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onSeatClick({ ...seat, type: 'AM' });
          }}
        >
          AM
        </button>

        <button
          type="button"
          className={`seat-badge pm ${seat.pmBoarded ? 'active' : ''}`}
          data-interactive="true"
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onSeatClick({ ...seat, type: 'PM' });
          }}
        >
          PM
        </button>
      </div>
    </div>
  );
}

export default SeatBox;