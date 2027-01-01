// Desafio de corrida de janeiro. Para criar outro desafio, adicione um novo objeto a CHALLENGES.
export const CHALLENGES = [{
  id: 'corrida-jan-2027',
  title: 'Desafio de Corrida — Janeiro',
  start: '2027-01-01',
  end: '2027-01-31',
  // km:0 = descanso. Dias seguem a tabela enviada.
  days: [3,0,3,0,4,0,5,3,0,4,0,4,0,6,4,0,4,0,5,0,6,4,0,5,0,5,0,7,0,3,5]
    .map((km, i) => ({ date: `2027-01-${String(i + 1).padStart(2, '0')}`, km })),
}];
