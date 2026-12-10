export function forecastSummary(rows){
 return {dishes:rows.length,portions:rows.reduce((sum,row)=>sum+Number(row.predictedQuantity||0),0),learned:rows.filter(row=>row.modelType==='LSTM').length,historical:rows.filter(row=>row.modelType!=='LSTM').length};
}
