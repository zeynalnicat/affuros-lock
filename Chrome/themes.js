globalThis.affurosPalette = name => {
  const palette = {
    vesper:['#100e19','#211b30','#d0b3ff','#f8f2ff','#bfb5cf','#181021'],
    rose:['#180d12','#321822','#ff9cae','#fff1e9','#dfb8bf','#300917'],
    ivory:['#efe8db','#fffaf1','#744529','#302318','#715c48','#fff8ed']
  };
  const colors=palette[name] || palette.vesper;
  return ['bg','surface','accent','ink','muted','on'].map((key,i)=>'--af-'+key+':'+colors[i]+';').join('');
};
