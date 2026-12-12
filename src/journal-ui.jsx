import React, { useEffect, useId, useReducer, useRef } from 'react';
import { Glyph } from './art.jsx';
import { limit, moods } from './state.js';
import { journalDisplay, journalDraft, journalRewardText, journalSaveReason, journalTransition } from './journal-display.js';
import './journal-ui.css';

export function JournalCard({ row, disabled, onSave }) {
  const [view, dispatch] = useReducer(journalTransition, row, journalDisplay);
  const composing = useRef(false);
  const submitting = useRef(false);
  const saveId = useRef(0);
  const submit = useRef(null);
  const edit = useRef(null);
  const returnFocus = useRef(false);
  const reasonId = useId();
  const { draft } = view;
  const reason = journalSaveReason(draft, row, disabled);

  useEffect(() => {
    if (!view.editing && returnFocus.current) {
      returnFocus.current = false;
      edit.current?.focus({ preventScroll: true });
    }
  }, [view.editing]);

  function save(event) {
    event.preventDefault();
    if (reason || composing.current || event.nativeEvent.isComposing || submitting.current) return;
    submitting.current = true;
    const result = onSave(draft.mood, draft.text, event.nativeEvent.submitter || submit.current);
    if (!result?.applied) {
      submitting.current = false;
      return;
    }
    const id = ++saveId.current;
    dispatch({ type: 'saved', id, delta: result.delta });
    Promise.resolve(result.persisted).then(
      (saved) => dispatch({ type: 'persisted', id, saved }),
      () => dispatch({ type: 'persisted', id, saved: false }),
    );
  }

  function startEdit() {
    submitting.current = false;
    dispatch({ type: 'edit', row });
  }

  function cancelEdit() {
    composing.current = false;
    returnFocus.current = true;
    dispatch({ type: 'cancel', row });
  }

  if (!view.editing) {
    // After a synchronous apply, the parent owns the record; the accepted draft
    // gives us the same summary even before its new props arrive.
    const saved = row?.memo ? journalDraft(row) : draft;
    const reward = journalRewardText(view.reward);
    return (
      <article className="journal-summary" data-journal-summary tabIndex={-1} aria-label="저장한 오늘의 한 줄">
        <div className="journal-summary-head">
          <div className="journal-summary-title">
            <h1>오늘의 한 줄</h1>
            <span className="journal-mood" data-mood={saved.mood || undefined}>
              {saved.mood && <Glyph id={saved.mood} size={17} />}
              {moods[saved.mood] || '기분 미선택'}
            </span>
          </div>
          <button ref={edit} type="button" className="journal-edit" onClick={startEdit} disabled={disabled}>수정</button>
        </div>
        <p className="journal-summary-memo">{saved.text}</p>
        {reward && <span className="journal-reward" data-journal-reward>{reward}</span>}
        {view.storage === 'memory' && <p className="journal-memory">이 기록은 지금 이 화면에만 남아 있어요.</p>}
        {disabled && <p className="journal-memory">기기 날짜를 확인해 주세요.</p>}
      </article>
    );
  }

  return (
    <form className="entry journal-form" data-journal-editing onSubmit={save}>
      <h1>오늘의 한 줄</h1>
      <fieldset disabled={disabled}>
        <legend>오늘 마음은 어땠나요?</legend>
        <div className="moods">
          {Object.entries(moods).map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={draft.mood === id}
              data-mood={id}
              onClick={() => dispatch({ type: 'mood', value: id })}
            >
              <Glyph id={id} size={26} />{label}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="memo">
        <span>기억하고 싶은 순간</span>
        <textarea
          aria-label="오늘의 한 줄"
          rows={2}
          value={draft.text}
          maxLength={limit}
          disabled={disabled}
          placeholder="오늘 있었던 작은 일을 적어 보세요."
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={() => { composing.current = false; }}
          onChange={(e) => dispatch({ type: 'text', value: e.target.value })}
        />
      </label>
      <div className="journal-form-foot">
        <div className="journal-form-hint">
          <small>{draft.text.length} / {limit}</small>
          {reason && <small id={reasonId} data-journal-save-reason>{reason}</small>}
        </div>
        <div className="journal-form-actions">
          {row?.memo && <button className="journal-cancel" type="button" onClick={cancelEdit}>취소</button>}
          <button ref={submit} type="submit" className="primary" aria-describedby={reason ? reasonId : undefined} disabled={!!reason}>
            {row?.memo ? '오늘 기록 수정' : '오늘 기록 저장'}
          </button>
        </div>
      </div>
    </form>
  );
}
