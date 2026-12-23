// What the climbers say on the way up, and what Pip whispers at each fire.
export const ZONE_LINES = {
  bruno: ['A dead village. Tough crowd.', 'Trees I can handle. It is the whispering I do not like.', 'I once bombed in a cave. The echo laughed twice.', 'If I fall from here, tell them I was funny.', 'All those years I told his joke. His. Not mine.'],
  mina: ['Camera on. If there is a ghost here, I finally get my proof.', 'Cold spots everywhere. I am fine. I am completely fine.', 'Forty books about ghosts. I never met one. I made it all up.', 'The wind sounds like a child. It is only wind. It is only wind.', 'You are real. I am so sorry you are real.'],
  gogo: ['Who leaves a whole village and no snacks?', 'I am not scared. I am hungry. It feels the same.', 'Last climb, I let go of a rope. I never told anyone.', 'Do not look down. Think about soup. Hot soup.', 'This time I will not let go.'],
  tara: ['My grandfather was the guide here. He never spoke about this place.', 'Stay on the path. Mind the dry twigs.', 'Quiet in here. Noise brings the ice down.', 'Here. They turned back here. They heard him, and they turned back.', 'My family left you up here, Pip. I came to say it.'],
};
export const PIP_LINES = {
  1: 'You stopped to listen. They never did.', 2: 'I was only eight. How old are you?', 3: 'I can hear your heart. It is louder than the bell was.', 5: 'Everyone is here now. Sit down.',
  4: { bruno: 'You have Mr. Aldo’s face. He laughed first.', mina: 'You have Rosa’s face. She laughed, and then she looked away.', gogo: 'You have Otto’s face. He laughed so much that he cried.', tara: 'Your grandfather heard me calling. Did he tell you?' },
};
export const HURT_LINES = { bruno: ['That was not in the act!', 'I have died on stage. This is worse.'], mina: ['I am writing this down. Later.', 'Not scientific! Ow!'], gogo: ['My back! And my sandwich!', 'I need a snack. And a doctor.'], tara: ['Get up. Keep going.', 'Bad grip. My fault.'] };
// Pip's game at the bell: [seconds, words]. The jokes come from the shared rules.
export const ASK_LINES = [[0.7, 'You came. Nobody ever came.'], [4.6, 'Now we play their game. I tell the joke. You do not laugh.']];
export const RING_LINES = { 1: 'Stop that. It is too late.', 2: 'They will only laugh. They always laugh.' };
// What your climber says to him if nobody laughs.
export const ENDING_LINES = { bruno: 'I told your story as a joke. I am sorry, Pip.', mina: 'I hear you. I will write it down. The true one.', gogo: 'I have you, little one. I will not let go.', tara: 'They heard you calling, and turned back. I did not.' };
