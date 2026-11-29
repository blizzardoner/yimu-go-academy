export function canComplete(item, session) {
  if (item.archive) return session.mode === 'train' && session.step === item.moves.length;
  if (item.moves) return session.step === item.moves.length && session.quizCorrect === true;
  const moveDone = !item.answer || session.solved === true;
  const quizDone = !item.quiz || session.quizCorrect === true;
  return moveDone && quizDone;
}
