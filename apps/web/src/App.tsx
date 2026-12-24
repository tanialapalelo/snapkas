import {useEffect, useState} from 'react'

function App() {
  const [status, setStatus] = useState("loading")

  useEffect(()=>{
    fetch('/api/health').then(response => {
      if (response.ok) {
        setStatus('healthy')
      } else {
        setStatus('not healthy')
      }
    }).catch(error => {
      setStatus("not healthy")
      console.error(error);
    })
  }, [])
  return (
    <p>{status}</p>
  )
}

export default App
