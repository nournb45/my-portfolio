const form = document.getElementById("recommendation-form");
const list = document.getElementById("recc");

form.addEventListener("submit", function (e) {
  e.preventDefault();

  const message = document.getElementById("message").value.trim();
  const author = document.getElementById("author").value.trim();

  if (!message) {
    alert("Please write a recommendation before submitting.");
    return;
  }

  // Confirmation pop-up
  const confirmSubmit = confirm("Do you want to submit this recommendation?");
  if (!confirmSubmit) return;

  // Create new recommendation
  const newRec = document.createElement("blockquote");
  newRec.classList.add("recommenda");

  newRec.innerHTML = `
    <p>${message}</p>
    ${author ? `<footer>- ${author}</footer>` : ""}
  `;

  // Append to the list
  list.appendChild(newRec);

  // Success message
  alert("Thank you! Your recommendation has been added.");

  // Reset form
  form.reset();
});
