/* 1-Click Reviewer Demo Conversations (FR & EN)
   Humorous, realistic couple/friend debates with multi-day timestamps so reviewers
   immediately experience spark detection, timeline, roles, fights, doubts, and shareable results. */

const HOUR = 3600e3;
const DAY = 24 * HOUR;

function buildMessages(now, items) {
  return items.map(([offsetHours, sender, text]) => ({
    sender,
    text,
    at: now - Math.round(offsetHours * HOUR)
  }));
}

export function getDemoConversation(lang = 'fr', now = Date.now()) {
  if (lang === 'en') {
    return {
      name: 'Alex (Demo — The Pizza & Vacation Debate)',
      isDemo: true,
      messages: buildMessages(now, [
        [78, 'Maya', 'Hey! Did you book the train tickets for Saturday yet?'],
        [77.8, 'Alex', 'Not yet, I will do it tonight I promise!'],
        [77.5, 'Maya', 'Awesome, thank you so much!'],
        [60, 'Maya', 'Quick check — did you grab those tickets before prices went up?'],
        [47, 'Alex', 'k'],
        [46.9, 'Maya', 'Seriously? I waited 13 hours for just "k"? Did you book them or not?'],
        [46.8, 'Alex', 'You always nag me about tiny things, it is always the same with you'],
        [46.7, 'Maya', 'I am not nagging, the train literally sold out last month when we waited!'],
        [46.6, 'Alex', 'You are overreacting, you are making this up, there are plenty of seats'],
        [46.5, 'Maya', 'Look at the screenshot, only €120 seats left. Forget it, do whatever you want.'],
        [46.4, 'Alex', 'Sorry, but if you took it calmly we would not be arguing right now'],
        [46.2, 'Maya', 'Let us calm down and talk tonight, okay? I just want a nice trip.'],
        [46.0, 'Alex', 'Fine'],
        [26, 'Maya', 'Hey, what should we order for dinner? Sushi or pizza?'],
        [25.9, 'Alex', 'Pizza obviously, you are ridiculous for even asking haha 😂'],
        [25.8, 'Maya', 'Haha okay fair, margherita or spicy pepperoni?'],
        [25.7, 'Alex', 'Spicy! And I booked the Saturday train btw'],
        [25.6, 'Maya', 'Wait really?! Thank you!! ❤️'],
        [10, 'Alex', 'Did you really eat my last slice of cold pizza from the fridge?'],
        [9.8, 'Maya', 'I thought you said you were full yesterday!'],
        [9.7, 'Alex', 'You never listen! You only think about yourself, after everything I have done for this trip'],
        [9.6, 'Maya', 'Whoa, it was one slice of pizza! You are being so unfair right now.'],
        [9.5, 'Alex', 'Shut up, you are pathetic when you get caught. Not my problem anymore, leave me alone'],
        [9.4, 'Maya', 'Hey, that actually hurt. I am really sorry I ate your slice, I will buy you a fresh box tonight.'],
        [9.2, 'Maya', 'Can we talk like adults instead of insulting each other?'],
        [9.0, 'Alex', 'I understand, I was wrong to snap like that. Sorry for being harsh.'],
        [8.9, 'Maya', 'Thank you, I love you. Two pizzas tonight, truce?'],
        [8.8, 'Alex', 'Deal! Love you too ❤️']
      ])
    };
  }

  return {
    name: 'Lucas (Démo — La Guerre du Dimanche)',
    isDemo: true,
    messages: buildMessages(now, [
      [78, 'Camille', 'Coucou ! Tu as pensé à réserver les billets de train pour samedi ?'],
      [77.8, 'Lucas', 'Pas encore, je m’en occupe ce soir promis !'],
      [77.5, 'Camille', 'Super, merci mon cœur ❤️'],
      [60, 'Camille', 'Alors, tu as pris les billets avant que les prix explosent ?'],
      [47, 'Lucas', 'ok'],
      [46.9, 'Camille', 'Sérieux ? 13 heures pour répondre « ok » ? Tu les as pris ou pas ?'],
      [46.8, 'Lucas', "Tu fais toujours un drame pour rien, c'est toujours pareil avec toi"],
      [46.7, 'Camille', "Je ne fais pas un drame, le mois dernier c'était complet !"],
      [46.6, 'Lucas', 'Tu te fais des films, tu exagères comme d’habitude, il reste plein de places'],
      [46.5, 'Camille', 'Regarde la capture, il ne reste que des places à 120 €. Laisse tomber, fais ce que tu veux.'],
      [46.4, 'Lucas', "Désolé mais si tu le prenais mieux on ne se disputerait pas"],
      [46.2, 'Camille', 'On se calme et on en parle ce soir ? Je veux juste qu’on passe un bon week-end.'],
      [46.0, 'Lucas', 'mouais'],
      [26, 'Camille', 'On commande quoi ce soir ? Sushi ou pizza ?'],
      [25.9, 'Lucas', "Pizza évidemment, t'es nul en choix culinaire mdr 😂"],
      [25.8, 'Camille', 'Haha d’accord ! Quatre fromages ou diavola ?'],
      [25.7, 'Lucas', 'Diavola ! Et au fait j’ai réservé le train de samedi'],
      [25.6, 'Camille', 'Sérieux ?! Merci beaucoup !! ❤️'],
      [10, 'Lucas', 'Dis-moi que tu n’as pas mangé ma dernière part de pizza froide dans le frigo ?'],
      [9.8, 'Camille', 'Je croyais que tu n’avais plus faim hier soir !'],
      [9.7, 'Lucas', "Tu n'écoutes jamais ! Tu ne penses qu'à toi après tout ce que j'ai fait pour le week-end"],
      [9.6, 'Camille', "C'est une part de pizza Lucas, tu vas un peu loin là."],
      [9.5, 'Lucas', "Ferme-la, tu fais pitié quand tu te cherches des excuses. C'est pas mon problème, lâche-moi"],
      [9.4, 'Camille', "Là ça m'a vraiment blessée. Je suis vraiment désolée pour ta part, je t'en rachète une entière ce soir."],
      [9.2, 'Camille', "On peut en parler calmement au lieu de s'insulter ?"],
      [9.0, 'Lucas', "Je comprends, j'ai eu tort de m'emporter comme ça. Pardon."],
      [8.9, 'Camille', "Merci, je t'aime. Deux pizzas ce soir, trêve ?"],
      [8.8, 'Lucas', "Marché conclu ! Je t'aime aussi ❤️"]
    ])
  };
}
