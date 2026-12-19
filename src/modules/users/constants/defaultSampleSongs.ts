export interface SampleSongTemplate {
  title: string;
  artist: string;
  tone: string;
  bpm: number;
  time_signature: string;
  chord_pro: string;
  sections: unknown[];
  audio_files: unknown[];
}

export const DEFAULT_SAMPLE_SONGS: SampleSongTemplate[] = [
  {
    "title": "Bondade de Deus",
    "artist": "Isaías Saad",
    "tone": "D",
    "bpm": 78,
    "time_signature": "4/4",
    "chord_pro": "[Intro]\n[||:] [D9][|][A9] [:||]{violão/pad 2x}\n\n[Verso 1]\n{Violão conduz com pads}\n\nTe amo, [D9]Deus, tua [G]graça nunca [d]falha\nTo[a/c#]dos os d[bm7]ias \neu es[g]tou em tuas [asus4]mãos\nDesde quando me le[bm7]vanto \n[g]    até eu [d]me deit[a/c#]ar\n[bm7]        Eu canta[g]rei \nda bon[asus4]dade de [d]Deus\n\n[Refrão]\n{Entra sampler}\n\n[g]    És fiel em todo [d]tempo\n[g]    Em todo tempo tu és [d]tão, tão [a9]bom\n[g]    Com todo fôlego que [bm7]tenho\nEu canta[g]rei da\n bon[asus4]dade de [d]Deus\n\n[Verso 2]\n{Entra banda com ritmo}\nTua doce [d]voz \nque me [g]guia em meio ao f[d]ogo\nNa es[a/c#]curi[bm7]dão, \ntua pre[g]sença me con[a9]forta\nEu sei que és meu [bm7]pai, \n[g]    que a[d]migo [a/c#]és\n[bm7]     E eu vivo [g]na \nbon[a9]dade de [d]Deus\n\n[Refrão 2x]\n\n[g]    És fiel em todo [d]tempo\n[g]    Em todo tempo tu és [d]tão, tão [a9]bom\n[g]    Com todo fôlego que [bm7]tenho\nEu canta[g]rei da\n bon[asus4]dade de [d]Deus\n[Instrumental]\n{riff guitarra 2x}\n[||][d][|][d][|][d][|][d][||]\n\n[Ponte]\n{Marcação crescente}\n[d/f#]         Tua bondade me [g]seguirá\nMe [asus4]seguirá, sen[d9]hor\n[d/f#]         Tua bondade me [g]seguirá\nMe [asus4]seguirá, sen[d9]hor\n\nEu me [d/f#]rendo a ti, \nte [g]dou meu ser\nEnt[a9]rego tudo a [bm7]ti\n[d/f#]         Tua bondade me [g]seguirá\nMe [asus4]seguirá, sen[d9]hor\n{forte com ritmo}\n[d/f#]         Tua bondade me [g]seguirá\nMe [asus4]seguirá, sen[d9]hor\n[d/f#]         Tua bondade me [g]seguirá\nMe [asus4]seguirá, sen[d9]hor\n\nEu me [d/f#]rendo a ti, \nte [g]dou meu ser\nEnt[a9]rego tudo a [bm7]ti\n[d/f#]         Tua bondade me [g]seguirá                                  \nMe [asus4]seguirá, sen[d9]hor   [||][d9][||]{riff guitarra}\n\n[Refrão 2x]\n{Violão/pad/sampler}\n[g]    És fiel em todo [d]tempo\n[g]    Em todo tempo tu és [d]tão, tão [a9]bom\n[g]    Com todo fôlego que [bm7]tenho\nEu canta[g]rei da  \n bon[asus4]dade de [d]Deus{crescendo}\n\n{Com ritmo}\n\n[g]    És fiel em todo [d]tempo\n[g]    Em todo tempo tu és [d]tão, tão [a9]bom\n[g]    Com todo fôlego que [bm7]tenho\nEu canta[g]rei da  \n bon[asus4]dade de [d]Deus {Final deixa soar}",
    "sections": [],
    "audio_files": [
      {
        "id": "1684a94993443de94b996614cf736bf7",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786432/maestro_cifras_uploads/1787786421519-AG_1.wav",
        "name": "AG_1",
        "type": "stem"
      },
      {
        "id": "04b5dc2765248777e517d49bc39db49d",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786442/maestro_cifras_uploads/1787786435061-EG_Solo_1.wav",
        "name": "EG Solo_1",
        "type": "stem"
      },
      {
        "id": "2bd13a9774bb872f6d1edb85393e89b6",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786453/maestro_cifras_uploads/1787786443804-EG_1_1.wav",
        "name": "EG 1_1",
        "type": "stem"
      },
      {
        "id": "65f6558e3d9e19c89515a4e3f133963a",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786462/maestro_cifras_uploads/1787786455914-EG_2_1.wav",
        "name": "EG 2_1",
        "type": "stem"
      },
      {
        "id": "f383fc09b81e9d6e23748d5f5251c060",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786474/maestro_cifras_uploads/1787786464866-Keys_Synth_1.wav",
        "name": "Keys Synth_1",
        "type": "stem"
      },
      {
        "id": "1404a236ccec07c8602974c2eab78fdb",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786486/maestro_cifras_uploads/1787786476231-Loop_1.wav",
        "name": "Loop_1",
        "type": "stem"
      },
      {
        "id": "19c6e4ff79bbe274bbd51bbb1e2722e7",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786498/maestro_cifras_uploads/1787786488279-DRUMS_1.wav",
        "name": "DRUMS_1",
        "type": "stem"
      },
      {
        "id": "39bcb73e8d6da9dcd68d2a8c36874266",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786506/maestro_cifras_uploads/1787786500787-Keys_Piano_1.wav",
        "name": "Keys Piano_1",
        "type": "stem"
      },
      {
        "id": "0b2b80db4e743e2b8cb1684084406ab8",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786514/maestro_cifras_uploads/1787786508263-Bass_1.wav",
        "name": "Bass_1",
        "type": "stem"
      },
      {
        "id": "61ca8dce3b3e4747d664bb99822d17e5",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786523/maestro_cifras_uploads/1787786518368-vocals_1.wav",
        "name": "vocals_1",
        "type": "stem"
      },
      {
        "id": "3f71115cf6ad6f3df198d3c1842c69b6",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786537/maestro_cifras_uploads/1787786525992-CLICK_137.wav",
        "name": "CLICK_137",
        "type": "stem"
      },
      {
        "id": "a57ae35a05d8dcff4a0c82a8e934e4a7",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786549/maestro_cifras_uploads/1787786539096-Guia_1.wav",
        "name": "Guia_1",
        "type": "stem"
      },
      {
        "id": "26f1d854f30621228362f34a6508cb10",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786557/maestro_cifras_uploads/1787786551110-Keys_Pads_1.wav",
        "name": "Keys Pads_1",
        "type": "stem"
      },
      {
        "id": "97478cde2192915e1929ff52e9f56277",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1787786573/maestro_cifras_uploads/1787786562849-Keys_Synth_2_1.wav",
        "name": "Keys Synth 2_1",
        "type": "stem"
      },
      {
        "id": "9129f341c3469beb4163b8ba62d63728",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1797691308/maestro_cifras_uploads/1797691304319-CONJ.wav",
        "name": "CONJ",
        "type": "voice"
      },
      {
        "id": "a457dedb97bd4e8f9bff65990bfc8905",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1797691315/maestro_cifras_uploads/1797691311364-CONT.wav",
        "name": "CONT",
        "type": "voice"
      },
      {
        "id": "54a8ff55d7d127ec7bc96990d0c3f23b",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1797691322/maestro_cifras_uploads/1797691318282-1SOP_TEN.wav",
        "name": "1SOP_TEN",
        "type": "voice"
      },
      {
        "id": "d477cd3cc710f183c725f2c38b90aba1",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1797691330/maestro_cifras_uploads/1797691326300-2SOP_BAR.wav",
        "name": "2SOP_BAR",
        "type": "voice"
      }
    ]
  },
  {
    "title": "A Ele a Glória",
    "artist": "Diante do Trono",
    "tone": "G",
    "bpm": 75,
    "time_signature": "4/4",
    "chord_pro": "[Intro] \n\n{Teclado}\n[||:][Em7][|][C9][|][D9(11)][|][Em7(9)][:||]{2x} \n[||][Em7(9)][|][Em7(9)][|][Em7(9)] [||] \n\n[VErso1-{4x}] \n\n{Teclado}\n[Em7]    Porque dEle e por [C9]Ele\nPara [D9(11)]Ele são \ntodas as c[Em7(9)]oisas\n\n[Refrão-2x]\n\n{teclado}\nA Ele a Gl[C9]ó-o-ri[D9(11)]a, a Ele a \nGl[G]ó-o-o-[D/F#]o-o-o-r[Em7]ia\nEle a Gl[C9]óri[Bm7]a, \npra sempre am[Em7(9)]ém\n\n[Instrumental]\n{teclado/baixo/guitarra}\n[||][Em7(9)][|][Em7(9)][|][Em7(9)][||]\n\n[verso2-{2x}]\n\n{Entra banda}\n[Em7]      Quão profundas riqu[C9]ezas\nO sab[D9(11)]er \ne o conhecer de D[Em7(9)]eus\nQuão insond[C9]áveis, \nseus ju[D9(11)]ízos\nE seus cam[Em7(9)]inhos \n\n[Refrão-2x]\n\nA Ele a Gl[C9]ó-o-ri[D9(11)]a, a Ele a \nGl[G]ó-o-o-[D/F#]o-o-o-r[Em7]ia\nEle a Gl[C9]óri[Bm7]a, \npra sempre am[Em7(9)]ém\n[Final] \nEle a Gl[C9]óri[Bm7]a,\nGl[C9]óri[Bm7]a,{2x}\nGl[C9]óri[B7]a,\npra sempre am[E]ém\n",
    "sections": [],
    "audio_files": [
      {
        "id": "0426a9ca2886584109d7684bc3c06533",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1784983428/maestro_cifras_uploads/1784983427567-CONTRALTO.mp3",
        "name": "Contralto",
        "type": "voice"
      },
      {
        "id": "f7c9c601e0482297ff948235b0f1b916",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1784983446/maestro_cifras_uploads/1784983445683-SOPRANO.mp3",
        "name": "Soprano",
        "type": "voice"
      },
      {
        "id": "60c1a94166923379a52af07fd4a2b809",
        "url": "https://res.cloudinary.com/rbgwpyhm/video/upload/v1784983460/maestro_cifras_uploads/1784983459402-TENOR.mp3",
        "name": "Tenor",
        "type": "voice"
      }
    ]
  }
];
