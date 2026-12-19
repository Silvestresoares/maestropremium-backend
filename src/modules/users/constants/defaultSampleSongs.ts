export interface SampleSongTemplate {
  title: string;
  artist: string;
  tone: string;
  bpm: number;
  time_signature: string;
  chord_pro: string;
  sections: unknown[];
}

export const DEFAULT_SAMPLE_SONGS: SampleSongTemplate[] = [
  {
    "title": "Bondade de Deus",
    "artist": "Isaías Saad",
    "tone": "D",
    "bpm": 78,
    "time_signature": "4/4",
    "chord_pro": "[Intro]\n[||:] [D9][|][A9] [:||]{violão/pad 2x}\n\n[Verso 1]\n{Violão conduz com pads}\n\nTe amo, [D9]Deus, tua [G]graça nunca [d]falha\nTo[a/c#]dos os d[bm7]ias \neu es[g]tou em tuas [asus4]mãos\nDesde quando me le[bm7]vanto \n[g]    até eu [d]me deit[a/c#]ar\n[bm7]        Eu canta[g]rei \nda bon[asus4]dade de [d]Deus\n\n[Refrão]\n{Entra sampler}\n\n[g]    És fiel em todo [d]tempo\n[g]    Em todo tempo tu és [d]tão, tão [a9]bom\n[g]    Com todo fôlego que [bm7]tenho\nEu canta[g]rei da\n bon[asus4]dade de [d]Deus\n\n[Verso 2]\n{Entra banda com ritmo}\nTua doce [d]voz \nque me [g]guia em meio ao f[d]ogo\nNa es[a/c#]curi[bm7]dão, \ntua pre[g]sença me con[a9]forta\nEu sei que és meu [bm7]pai, \n[g]    que a[d]migo [a/c#]és\n[bm7]     E eu vivo [g]na \nbon[a9]dade de [d]Deus\n\n[Refrão 2x]\n\n[g]    És fiel em todo [d]tempo\n[g]    Em todo tempo tu és [d]tão, tão [a9]bom\n[g]    Com todo fôlego que [bm7]tenho\nEu canta[g]rei da\n bon[asus4]dade de [d]Deus\n[Instrumental]\n{riff guitarra 2x}\n[||][d][|][d][|][d][|][d][||]\n\n[Ponte]\n{Marcação crescente}\n[d/f#]         Tua bondade me [g]seguirá\nMe [asus4]seguirá, sen[d9]hor\n[d/f#]         Tua bondade me [g]seguirá\nMe [asus4]seguirá, sen[d9]hor\n\nEu me [d/f#]rendo a ti, \nte [g]dou meu ser\nEnt[a9]rego tudo a [bm7]ti\n[d/f#]         Tua bondade me [g]seguirá\nMe [asus4]seguirá, sen[d9]hor\n{forte com ritmo}\n[d/f#]         Tua bondade me [g]seguirá\nMe [asus4]seguirá, sen[d9]hor\n[d/f#]         Tua bondade me [g]seguirá\nMe [asus4]seguirá, sen[d9]hor\n\nEu me [d/f#]rendo a ti, \nte [g]dou meu ser\nEnt[a9]rego tudo a [bm7]ti\n[d/f#]         Tua bondade me [g]seguirá                                  \nMe [asus4]seguirá, sen[d9]hor   [||][d9][||]{riff guitarra}\n\n[Refrão 2x]\n{Violão/pad/sampler}\n[g]    És fiel em todo [d]tempo\n[g]    Em todo tempo tu és [d]tão, tão [a9]bom\n[g]    Com todo fôlego que [bm7]tenho\nEu canta[g]rei da  \n bon[asus4]dade de [d]Deus{crescendo}\n\n{Com ritmo}\n\n[g]    És fiel em todo [d]tempo\n[g]    Em todo tempo tu és [d]tão, tão [a9]bom\n[g]    Com todo fôlego que [bm7]tenho\nEu canta[g]rei da  \n bon[asus4]dade de [d]Deus {Final deixa soar}",
    "sections": []
  },
  {
    "title": "A Ele a Glória",
    "artist": "Diante do Trono",
    "tone": "G",
    "bpm": 75,
    "time_signature": "4/4",
    "chord_pro": "[Intro] \n\n{Teclado}\n[||:][Em7][|][C9][|][D9(11)][|][Em7(9)][:||]{2x} \n[||][Em7(9)][|][Em7(9)][|][Em7(9)] [||] \n\n[VErso1-{4x}] \n\n{Teclado}\n[Em7]    Porque dEle e por [C9]Ele\nPara [D9(11)]Ele são \ntodas as c[Em7(9)]oisas\n\n[Refrão-2x]\n\n{teclado}\nA Ele a Gl[C9]ó-o-ri[D9(11)]a, a Ele a \nGl[G]ó-o-o-[D/F#]o-o-o-r[Em7]ia\nEle a Gl[C9]óri[Bm7]a, \npra sempre am[Em7(9)]ém\n\n[Instrumental]\n{teclado/baixo/guitarra}\n[||][Em7(9)][|][Em7(9)][|][Em7(9)][||]\n\n[verso2-{2x}]\n\n{Entra banda}\n[Em7]      Quão profundas riqu[C9]ezas\nO sab[D9(11)]er \ne o conhecer de D[Em7(9)]eus\nQuão insond[C9]áveis, \nseus ju[D9(11)]ízos\nE seus cam[Em7(9)]inhos \n\n[Refrão-2x]\n\nA Ele a Gl[C9]ó-o-ri[D9(11)]a, a Ele a \nGl[G]ó-o-o-[D/F#]o-o-o-r[Em7]ia\nEle a Gl[C9]óri[Bm7]a, \npra sempre am[Em7(9)]ém\n[Final] \nEle a Gl[C9]óri[Bm7]a,\nGl[C9]óri[Bm7]a,{2x}\nGl[C9]óri[B7]a,\npra sempre am[E]ém\n",
    "sections": []
  }
];
