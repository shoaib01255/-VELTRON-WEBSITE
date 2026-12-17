
document.addEventListener('DOMContentLoaded',()=>{
 const toggle=document.querySelector('.menu-btn'), links=document.querySelector('.navlinks');
 if(toggle&&links) toggle.addEventListener('click',()=>{const open=links.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open));});
 document.querySelectorAll('[data-copy]').forEach(btn=>btn.addEventListener('click',async()=>{
   const value=btn.getAttribute('data-copy');
   try{await navigator.clipboard.writeText(value);const old=btn.textContent;btn.textContent='Copied';setTimeout(()=>btn.textContent=old,1400);}
   catch(e){btn.textContent='Copy unavailable';}
 }));

 const contactForm=document.querySelector('#contact-form');
 if(contactForm){
   const submit=contactForm.querySelector('#comment-submit');
   const status=contactForm.querySelector('#contact-status');
   contactForm.addEventListener('submit', async (event)=>{
     event.preventDefault();
     status.textContent='Sending…';
     submit.disabled=true;
     const payload={
       name:contactForm.querySelector('[name="name"]').value.trim(),
       email:contactForm.querySelector('[name="email"]').value.trim(),
       message:contactForm.querySelector('[name="message"]').value.trim(),
       company:contactForm.querySelector('[name="company"]').value.trim()
     };
     try{
       const response=await fetch('/api/comments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
       const result=await response.json().catch(()=>({}));
       if(!response.ok) throw new Error(result.error||'The message could not be sent.');
       contactForm.reset();
       status.textContent='Thank you. Your message has been submitted.';
     }catch(error){status.textContent=error.message||'Unable to send your message. Please try again.';}
     finally{submit.disabled=false;}
   });
 }

 const year=document.querySelector('[data-year]');if(year)year.textContent=new Date().getFullYear();
});
